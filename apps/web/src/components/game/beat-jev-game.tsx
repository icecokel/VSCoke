"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGame } from "@/contexts/game-context";
import { useCustomRouter } from "@/hooks/use-custom-router";
import { ApiError } from "@/lib/api-client";
import { trackUsageEvent } from "@/lib/usage-analytics";
import {
  continueBeatJevMatch,
  createBeatJevMatch,
  getBeatJevMatch,
  nextBeatJevGame,
  playBeatJevAction,
  gameIds,
  type MatchSnapshot,
} from "@/services/beat-jev-service";
import { BeatJevBoard } from "./beat-jev-board";
import { resolveBeatJevErrorMessage } from "./beat-jev-error";
import { PixelGameIcon, PixelJev, PixelPlayer } from "./beat-jev-pixel-art";
import styles from "./beat-jev-game.module.css";

const storageKey = "beat-jev-match-id";

const forgetExpiredMatch = () => {
  sessionStorage.removeItem(storageKey);
};

const isMissingMatch = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 404;

const isStateConflict = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 409;

const isJevTurnOver = (snapshot: MatchSnapshot): boolean =>
  snapshot.status !== "PLAYING" || snapshot.game.turn !== "JEV";

// JEV 응답은 보통 1초 안에 오고 한 수의 제한 시간은 12초다. 여러 수를 잇는 차례까지 기다릴 만큼만 읽는다.
const jevTurnReadIntervalMs = 1000;
const jevTurnReadLimit = 20;

// continue는 IP별 사용량 제한에 걸리므로 다시 보내지 않고 상태 조회만 반복한다.
const readUntilJevTurnEnds = async (
  matchId: string,
  isActive: () => boolean,
): Promise<MatchSnapshot> => {
  for (let attempt = 1; ; attempt += 1) {
    const snapshot = await getBeatJevMatch(matchId);
    if (isJevTurnOver(snapshot) || attempt >= jevTurnReadLimit || !isActive()) return snapshot;
    await new Promise(resolve => setTimeout(resolve, jevTurnReadIntervalMs));
  }
};

export const BeatJevGame = () => {
  const path = `/${useLocale()}/game/beat-jev`;
  const t = useTranslations("Game.beatJev");
  const router = useCustomRouter();
  const { setGamePlaying } = useGame();
  const [match, setMatch] = useState<MatchSnapshot | null>(null);
  const [isLoaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<"start" | "action" | "jev" | "next" | "refresh" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 재시도 버튼이 다시 보낼 요청을 정한다. 새 매치 요청이 실패했으면 다시 조회할 매치가 없다.
  const [hasStartFailed, setStartFailed] = useState(false);
  // 화면에 있던 매치가 서버에서 사라졌을 때만 첫 화면에 이유를 알린다.
  const [isExpired, setExpired] = useState(false);
  // 기본 실패 문구와 상세 문구가 같으면 한 번만 보여준다.
  const errorText =
    error === null || error === t("requestFailed")
      ? t("requestFailed")
      : `${t("requestFailed")}: ${error}`;
  const inFlight = useRef(false);
  const isMounted = useRef(false);
  const previousMatch = useRef<MatchSnapshot | null>(null);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (
      match?.status === "COMPLETE" &&
      previousMatch.current?.id === match.id &&
      previousMatch.current.status !== "COMPLETE"
    ) {
      void trackUsageEvent("game_completed", "beat_jev", { path });
    }
    previousMatch.current = match;
  }, [match, path]);

  useEffect(() => {
    let active = true;
    const matchId = sessionStorage.getItem(storageKey);
    if (!matchId) {
      setLoaded(true);
      return;
    }
    getBeatJevMatch(matchId)
      .then(snapshot => {
        if (active) setMatch(snapshot);
      })
      .catch(cause => {
        if (!active) return;
        if (isMissingMatch(cause)) {
          forgetExpiredMatch();
          setMatch(null);
          setError(null);
        } else {
          setError(resolveBeatJevErrorMessage(cause, t));
        }
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    setGamePlaying(match !== null && match.status !== "COMPLETE");
    return () => setGamePlaying(false);
  }, [match, setGamePlaying]);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    const matchId = match?.id ?? sessionStorage.getItem(storageKey);
    if (!matchId) {
      setError(null);
      return;
    }
    inFlight.current = true;
    setBusy("refresh");
    setStartFailed(false);
    try {
      const snapshot = await getBeatJevMatch(matchId);
      setMatch(snapshot);
      setError(null);
    } catch (cause) {
      if (isMissingMatch(cause)) {
        forgetExpiredMatch();
        setMatch(null);
        setError(null);
        setExpired(true);
      } else {
        setError(resolveBeatJevErrorMessage(cause, t));
      }
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }, [match?.id, t]);

  const runMutation = useCallback(
    async (
      operation: "start" | "action" | "jev" | "next",
      request: () => Promise<MatchSnapshot>,
    ) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setBusy(operation);
      try {
        const snapshot = await request();
        if (operation === "start") void trackUsageEvent("game_started", "beat_jev", { path });
        setMatch(snapshot);
        sessionStorage.setItem(storageKey, snapshot.id);
        setError(null);
        setStartFailed(false);
        setExpired(false);
      } catch (cause) {
        setStartFailed(operation === "start");
        if (isMissingMatch(cause) && operation !== "start") {
          forgetExpiredMatch();
          setMatch(null);
          setError(null);
          setExpired(true);
        } else if (match?.id && operation !== "start") {
          // 자동 continue의 409는 새로고침 전 화면이 시작한 JEV 차례가 서버에서 아직 진행 중이거나
          // 방금 끝났다는 뜻이다. 오류로 보여 주지 않고 차례가 끝날 때까지 상태를 다시 읽는다.
          const isJevTurnRunning = operation === "jev" && isStateConflict(cause);
          if (!isJevTurnRunning) setError(resolveBeatJevErrorMessage(cause, t));
          try {
            const snapshot = isJevTurnRunning
              ? await readUntilJevTurnEnds(match.id, () => isMounted.current)
              : await getBeatJevMatch(match.id);
            setMatch(snapshot);
            if (isJevTurnRunning && !isJevTurnOver(snapshot)) {
              setError(resolveBeatJevErrorMessage(cause, t));
            }
          } catch (readError) {
            if (isMissingMatch(readError)) {
              forgetExpiredMatch();
              setMatch(null);
              setError(null);
              setExpired(true);
            } else if (isJevTurnRunning) {
              setError(resolveBeatJevErrorMessage(readError, t));
            }
          }
        } else {
          setError(resolveBeatJevErrorMessage(cause, t));
        }
      } finally {
        inFlight.current = false;
        setBusy(null);
      }
    },
    [match?.id, t, path],
  );

  useEffect(() => {
    if (
      !match ||
      !isLoaded ||
      busy ||
      error ||
      match.status !== "PLAYING" ||
      match.game?.turn !== "JEV"
    ) {
      return;
    }
    void runMutation("jev", () => continueBeatJevMatch(match.id, match.revision));
  }, [match, isLoaded, busy, error, runMutation]);

  const start = () => {
    void runMutation("start", createBeatJevMatch);
  };
  const act = (action: string) => {
    if (!match || !match.game?.legalActions.includes(action) || match.status !== "PLAYING") return;
    void runMutation("action", () => playBeatJevAction(match.id, match.revision, action));
  };
  const next = () => {
    if (!match || match.status !== "ROUND_END") return;
    void runMutation("next", () => nextBeatJevGame(match.id, match.revision));
  };
  const retry = () => {
    if (hasStartFailed) start();
    else void refresh();
  };
  const game = match?.game;
  const isBusy = busy !== null || error !== null || match?.status !== "PLAYING";
  const isComplete = match?.status === "COMPLETE";
  const isJevTurn = busy === "jev" || game?.turn === "JEV";
  // 오류가 떠 있으면 JEV 차례 요청을 다시 보내지 않으므로 "선택 중"이라고 하지 않는다.
  const isJevStalled =
    error !== null && busy === null && match?.status === "PLAYING" && game?.turn === "JEV";
  // 결과는 승부가 난 순간 history에 쌓인다. 그 한 건을 빼야 판이 끝날 때 보드가 다시 만들어지지
  // 않고, 무승부 재경기를 시작할 때만 값이 바뀐다.
  const gameRun = match && game ? match.history.length - (game.result === null ? 0 : 1) : 0;
  // 상태 창에서 말하는 쪽. 끝난 판은 이긴 쪽, 진행 중에는 차례인 쪽이다.
  const speaker =
    isComplete && match
      ? match.playerWins > match.jevWins
        ? "player"
        : "jev"
      : match?.status === "ROUND_END"
        ? game?.result === "JEV"
          ? "jev"
          : "player"
        : isJevTurn
          ? "jev"
          : "player";

  return (
    <main
      className={styles.arcade}
      data-testid="beat-jev-game"
      data-mode={match ? "playing" : "intro"}
    >
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true" />
            <span>{t("eyebrow")}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            className={styles.back}
            onClick={() => router.push("/game")}
          >
            <ArrowLeft aria-hidden="true" /> {t("backToGames")}
          </Button>
        </header>

        {!isLoaded ? (
          <div className={styles.loading} role="status">
            <Loader2
              className="size-7 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            <span className="sr-only">{t("loading")}</span>
          </div>
        ) : !match ? (
          <>
            <section className={styles.titleScreen}>
              <p className={styles.kicker}>
                <span aria-hidden="true">▶</span> {t("challengeTitle")}
              </p>
              <h1 className={styles.logo}>{t("title")}</h1>
              <div className={styles.versusStage} aria-hidden="true">
                <div className={styles.fighter} data-side="player">
                  <PixelPlayer className={styles.fighterSprite} />
                  <span className={styles.fighterName}>{t("you")}</span>
                </div>
                <b className={styles.versusMark}>{t("arcade.versus")}</b>
                <div className={styles.fighter} data-side="jev">
                  <span className={styles.fighterTag}>{t("arcade.opponent")}</span>
                  <PixelJev className={styles.fighterSprite} />
                  <span className={styles.fighterName}>{t("jev")}</span>
                </div>
              </div>
              <p className={styles.intro}>{t("intro")}</p>
              <Button
                type="button"
                size="lg"
                className={styles.start}
                onClick={start}
                disabled={busy !== null}
              >
                {busy === "start" ? (
                  <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <span aria-hidden="true">▶</span>
                )}
                {t("startMatch")}
              </Button>
              {error && (
                <div role="alert" className={styles.error}>
                  <p>{errorText}</p>
                  <Button type="button" variant="outline" onClick={retry} disabled={busy !== null}>
                    {t("retry")}
                  </Button>
                </div>
              )}
              {isExpired && !error && (
                <p role="status" className={styles.notice}>
                  {t("gameNotFound")}
                </p>
              )}
            </section>
            <div className={styles.matchRecipe}>
              {(
                [
                  ["03", "rounds"],
                  ["02", "wins"],
                  ["10", "games"],
                ] as const
              ).map(([number, label]) => (
                <div key={label}>
                  <strong>{number}</strong>
                  <span>{t(`arcade.${label}`)}</span>
                </div>
              ))}
            </div>
            <section className={styles.catalog} aria-labelledby="beat-jev-pool-title">
              <div className={styles.catalogHeader}>
                <h2 id="beat-jev-pool-title">{t("arcade.gamePool")}</h2>
                <p>{t("gameMix")}</p>
              </div>
              <ul className={styles.gamePool}>
                {gameIds.map(gameId => (
                  <li key={gameId}>
                    <PixelGameIcon gameId={gameId} className={styles.poolIcon} />
                    <span>{t(`games.${gameId}.title`)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : (
          <>
            <h1 className={styles.matchTitle}>{t("title")}</h1>
            <section className={styles.scoreHud} aria-label={t("matchScore")}>
              <div className={styles.contender} data-side="player">
                <span className={styles.portrait}>
                  <PixelPlayer className={styles.avatar} />
                </span>
                <div>
                  <span className={styles.playerName}>{t("you")}</span>
                  <div className={styles.winMarks} aria-hidden="true">
                    {[0, 1].map(index => (
                      <i key={index} data-earned={index < match.playerWins || undefined} />
                    ))}
                  </div>
                </div>
                <strong key={match.playerWins} className={styles.playerScore}>
                  {match.playerWins}
                </strong>
              </div>
              <div className={styles.versus}>
                <span>{t("arcade.firstToTwo")}</span>
                <b>{t("arcade.versus")}</b>
              </div>
              <div className={`${styles.contender} ${styles.opponent}`} data-side="jev">
                <span className={styles.portrait}>
                  <PixelJev className={styles.avatar} />
                </span>
                <div>
                  <span className={styles.playerName}>{t("jev")}</span>
                  <div className={styles.winMarks} aria-hidden="true">
                    {[0, 1].map(index => (
                      <i key={index} data-earned={index < match.jevWins || undefined} />
                    ))}
                  </div>
                </div>
                <strong key={match.jevWins} className={styles.playerScore}>
                  {match.jevWins}
                </strong>
              </div>
            </section>
            <ol className={styles.rounds} aria-label={t("matchGames")}>
              {match.games.map((gameId, index) => (
                <li
                  key={`${gameId}-${index}`}
                  data-active={(index === match.gameIndex && !isComplete) || undefined}
                >
                  <span className={styles.roundIndex}>{String(index + 1).padStart(2, "0")}</span>
                  {gameId ? (
                    <PixelGameIcon gameId={gameId} className={styles.roundIcon} />
                  ) : (
                    <span className={styles.roundUnknown} aria-hidden="true">
                      ?
                    </span>
                  )}
                  <span>{gameId ? t(`games.${gameId}.title`) : t("hiddenGame")}</span>
                </li>
              ))}
            </ol>
            {game && (
              <div key={`${match.id}-${match.gameIndex}`} className={styles.workspace}>
                <div className={styles.statusPanel}>
                  <div
                    className={styles.status}
                    role="status"
                    aria-live="polite"
                    data-result={game.result ?? undefined}
                    data-speaker={speaker}
                  >
                    <span className={styles.speaker} aria-hidden="true">
                      {speaker === "jev" ? (
                        <PixelJev className={styles.speakerSprite} />
                      ) : (
                        <PixelPlayer className={styles.speakerSprite} />
                      )}
                    </span>
                    <div className={styles.statusBody}>
                      <p className={styles.kicker}>{t("status")}</p>
                      <p
                        key={`${match.gameIndex}-${match.status}-${game.turn}-${game.result}`}
                        className={styles.statusText}
                      >
                        {isComplete
                          ? t(match.playerWins > match.jevWins ? "matchWon" : "matchLost")
                          : match.status === "ROUND_END"
                            ? t(
                                game.result === "PLAYER"
                                  ? "roundWon"
                                  : game.result === "JEV"
                                    ? "roundLost"
                                    : "roundDraw",
                              )
                            : isJevStalled
                              ? t("jevStalled")
                              : isJevTurn
                                ? t("jevThinking")
                                : t("yourTurn")}
                      </p>
                      {busy && (
                        <p className={styles.busy}>
                          <Loader2
                            className="size-4 animate-spin motion-reduce:animate-none"
                            aria-hidden="true"
                          />
                          {/* JEV 차례는 위 상태 문구가 이미 말하고 있어 같은 문장을 반복하지 않는다. */}
                          {busy !== "jev" && t(busy === "action" ? "saving" : "loading")}
                        </p>
                      )}
                    </div>
                  </div>
                  {error && (
                    <div role="alert" className={styles.error}>
                      <p>{errorText}</p>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={retry}
                        disabled={busy !== null}
                      >
                        <RotateCcw aria-hidden="true" />
                        {t("retry")}
                      </Button>
                    </div>
                  )}
                  {match.status === "ROUND_END" && (
                    <Button
                      type="button"
                      className={styles.primaryButton}
                      onClick={next}
                      disabled={busy !== null || error !== null}
                    >
                      <span aria-hidden="true">▶</span>
                      {t(game.result === "DRAW" ? "replay" : "nextGame")}
                    </Button>
                  )}
                  {isComplete && (
                    <Button
                      type="button"
                      className={styles.primaryButton}
                      onClick={start}
                      disabled={busy !== null}
                    >
                      <span aria-hidden="true">▶</span>
                      {t("playAgain")}
                    </Button>
                  )}
                </div>
                <section className={styles.gameSection} aria-labelledby="beat-jev-current-title">
                  <div className={styles.gameHeading}>
                    <PixelGameIcon gameId={game.gameId} className={styles.currentIcon} />
                    <div>
                      <p className={styles.kicker}>
                        {t("gameNumber", { number: match.gameIndex + 1 })} ·{" "}
                        {t(`games.${game.gameId}.kind`)}
                      </p>
                      <h2 id="beat-jev-current-title">{t(`games.${game.gameId}.title`)}</h2>
                    </div>
                  </div>
                  <p className={styles.gameRules}>{t(`games.${game.gameId}.rules`)}</p>
                  <div
                    className={styles.boardStage}
                    data-testid="beat-jev-board"
                    data-game={game.gameId}
                    data-flow-ignore
                  >
                    <BeatJevBoard
                      key={`${match.id}-${match.gameIndex}-${gameRun}`}
                      game={game}
                      onAction={act}
                      isBusy={isBusy}
                    />
                  </div>
                </section>
                <aside className={styles.aside}>
                  {match.history.length > 0 && (
                    <div className={styles.history}>
                      <h3>{t("history")}</h3>
                      <ol>
                        {match.history.map((item, index) => (
                          <li key={`${item.gameId}-${index}`}>
                            <span>{t(`games.${item.gameId}.title`)}</span>
                            <span data-result={item.result}>
                              {t(
                                item.result === "PLAYER"
                                  ? "win"
                                  : item.result === "JEV"
                                    ? "loss"
                                    : "draw",
                              )}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    className={styles.refresh}
                    onClick={() => void refresh()}
                    disabled={busy !== null}
                    aria-label={t("refresh")}
                  >
                    <RotateCcw aria-hidden="true" />
                    {t("refresh")}
                  </Button>
                </aside>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
};
