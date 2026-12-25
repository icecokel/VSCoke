"use client";

import { Pause, Volume2, VolumeX } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useGame } from "@/contexts/game-context";
import { useCustomRouter } from "@/hooks/use-custom-router";
import { ArcadeBasketballCourt } from "./arcade-basketball-court";
import {
  basketballReducer,
  countdownMs,
  flightDurationMs,
  getPerfectPower,
  getShotPower,
  isTrayBallAvailable,
  roundDurationMs,
  createShotDifficulty,
  getShotOutcome,
  meterSegments,
  streakBonusStart,
  traySides,
  type TraySide,
} from "./arcade-basketball-engine";
import { getTrayBallPose } from "./arcade-basketball-motion";
import styles from "./arcade-basketball.module.css";
import { ArcadeBasketballReady } from "./arcade-basketball-ready";
import { BasketballFlipScore } from "./basketball-flip-score";
import { BasketballResult } from "./basketball-result";
import { useBasketballEffects } from "./use-basketball-effects";
import {
  readPendingBasketballScore,
  clearPendingBasketballScore,
} from "./basketball-pending-score";

const bestScoreKey = "vscoke-arcade-basketball-best";
const isShotKey = (key: string) => key === " " || key === "Enter";

type ShotInput = { type: "key"; key: string } | { type: "pointer"; id: number };

const readBestScore = (): number => {
  try {
    const score = Number(localStorage.getItem(bestScoreKey));
    return Number.isSafeInteger(score) && score >= 0 ? score : 0;
  } catch {
    return 0;
  }
};

export const ArcadeBasketballGame = () => {
  const t = useTranslations("Game.arcadeBasketball");
  const game = useTranslations("Game");
  const router = useCustomRouter();
  const [state, dispatch] = useReducer(basketballReducer, { phase: "ready" });
  const [previousBest, setPreviousBest] = useState(0);
  const shotInput = useRef<ShotInput | null>(null);
  const shootRef = useRef<HTMLButtonElement>(null);
  const instructionId = "arcade-basketball-instruction";
  const { setGamePlaying } = useGame();
  const { isMuted, toggleMuted, unlockSound } = useBasketballEffects(state);

  const { phase } = state;
  const round = phase === "round" || phase === "paused" ? state.round : null;
  const isActive = !!round;
  const elapsedMs = round?.elapsedMs ?? 0;
  const countdown = round ? Math.max(0, Math.ceil((countdownMs - elapsedMs) / 1_000)) : 0;
  const remaining =
    phase === "finished"
      ? 0
      : Math.max(0, Math.ceil((roundDurationMs - Math.max(0, elapsedMs - countdownMs)) / 1_000));
  const score = phase === "finished" ? state.score : (round?.score ?? 0);
  const chargeStartedAt = round?.chargeStartedAt;
  const isCharging = chargeStartedAt != null;
  const difficulty = round?.heldBall?.difficulty;
  const power =
    isCharging && difficulty ? getShotPower(elapsedMs - chargeStartedAt, difficulty) : 0;
  const isInSweetSpot = !!difficulty && getShotOutcome(power, difficulty) === "basket";
  const shots = round?.shots ?? [];
  const heldBall = round?.heldBall ?? null;
  const trayBalls = traySides.filter(side => isTrayBallAvailable(round, side));
  const streak = round?.streak ?? 0;
  const feedbackShot = shots.findLast(
    shot => shot.isResolved && elapsedMs - shot.startedAt < flightDurationMs + 430,
  );
  const feedback = feedbackShot?.outcome;
  const isPlaying = phase === "round" && countdown === 0 && remaining > 0;
  const canPick = isPlaying && !heldBall;
  const canShoot = isPlaying && !!heldBall;

  const pickBall = (side: TraySide) => {
    if (!canPick || !trayBalls.includes(side)) return;
    const roundProgress = (elapsedMs - countdownMs) / roundDurationMs;
    dispatch({
      type: "pick",
      side,
      now: performance.now(),
      difficulty: createShotDifficulty(roundProgress),
    });
    shootRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    const pending = readPendingBasketballScore();
    if (!pending) return;
    // 복원한 결과도 저장된 최고 기록과 견준다. 읽지 않으면 매번 신기록으로 보인다.
    setPreviousBest(readBestScore());
    dispatch({ type: "restore-result", score: pending.score, stats: pending.stats });
  }, []);

  useEffect(() => {
    if (phase !== "round") return;

    let frame: number;
    const tick = (now: number) => {
      dispatch({ type: "tick", now });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  useEffect(() => {
    if (!isActive) return;
    setGamePlaying(true);
    return () => setGamePlaying(false);
  }, [isActive, setGamePlaying]);

  useEffect(() => {
    if (phase === "round") shootRef.current?.focus({ preventScroll: true });
  }, [phase]);

  useEffect(() => {
    const shootButton = shootRef.current;
    if (!isActive || !shootButton) return;

    // iOS의 확대 제스처는 pointerdown을 취소한 뒤에도 시작될 수 있다.
    const cancelTouchGesture = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
    };
    shootButton.addEventListener("touchstart", cancelTouchGesture, { passive: false });
    return () => shootButton.removeEventListener("touchstart", cancelTouchGesture);
  }, [isActive]);

  useEffect(() => {
    if (phase !== "finished" || score <= readBestScore()) return;
    try {
      localStorage.setItem(bestScoreKey, String(score));
    } catch {
      // 저장 공간에 접근할 수 없어도 이번 판의 결과는 보여 준다.
    }
  }, [phase, score]);

  const pause = useCallback(() => {
    shotInput.current = null;
    dispatch({ type: "pause", now: performance.now() });
  }, []);

  useEffect(() => {
    if (phase !== "round") return;

    const onVisibilityChange = () => {
      if (document.hidden) pause();
    };
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        pause();
      }
    };
    // 점수판 같은 빈 곳을 누르면 포커스가 슛 버튼을 떠나 body로 간다. 그때의 조작 키만 대신 받고,
    // 다른 버튼·메뉴에 있는 포커스는 그 요소의 조작으로 둔다.
    const onUnfocusedKey = (event: globalThis.KeyboardEvent) => {
      if (
        document.activeElement !== document.body ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const isHandled =
        event.type === "keydown"
          ? gameKeys.current.press(event.key, event.repeat)
          : gameKeys.current.release(event.key);
      if (!isHandled) return;
      event.preventDefault();
      shootRef.current?.focus({ preventScroll: true });
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", pause);
    window.addEventListener("keydown", onEscape);
    window.addEventListener("keydown", onUnfocusedKey);
    window.addEventListener("keyup", onUnfocusedKey);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", pause);
      window.removeEventListener("keydown", onEscape);
      window.removeEventListener("keydown", onUnfocusedKey);
      window.removeEventListener("keyup", onUnfocusedKey);
    };
  }, [phase, pause]);

  const start = () => {
    unlockSound?.();
    clearPendingBasketballScore();
    shotInput.current = null;
    setPreviousBest(readBestScore());
    dispatch({ type: "start", now: performance.now() });
  };

  const beginCharge = (input: ShotInput) => {
    if (!canShoot || shotInput.current) return false;
    shotInput.current = input;
    dispatch({ type: "press", now: performance.now() });
    return true;
  };

  const endCharge = (type: "release" | "cancel") => {
    shotInput.current = null;
    dispatch({ type, now: performance.now() });
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    if (beginCharge({ type: "pointer", id: event.pointerId })) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const endPointerCharge = (event: PointerEvent<HTMLButtonElement>, type: "cancel" | "release") => {
    const input = shotInput.current;
    if (input?.type === "pointer" && input.id === event.pointerId) endCharge(type);
  };

  // 게임이 쓴 키면 true를 돌려준다. 호출한 쪽이 브라우저 기본 동작을 막는다.
  const pressGameKey = (key: string, isRepeat: boolean): boolean => {
    if (canPick && (key === "ArrowLeft" || key === "ArrowRight")) {
      if (!isRepeat) pickBall(key === "ArrowLeft" ? "left" : "right");
      return true;
    }

    if (!isShotKey(key)) return false;
    if (isRepeat) return true;

    const nextBall = trayBalls[0];
    if (canPick && nextBall) {
      pickBall(nextBall);
    } else {
      beginCharge({ type: "key", key });
    }
    return true;
  };

  const releaseGameKey = (key: string): boolean => {
    if (!isShotKey(key)) return false;
    const input = shotInput.current;
    if (input?.type === "key" && input.key === key) endCharge("release");
    return true;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (pressGameKey(event.key, event.repeat)) event.preventDefault();
  };

  const onKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (releaseGameKey(event.key)) event.preventDefault();
  };

  // 창 전체 키 리스너는 판이 시작될 때 한 번만 달리므로 매 프레임 바뀌는 처리 함수를 ref로 넘긴다.
  const gameKeys = useRef({ press: pressGameKey, release: releaseGameKey });
  useEffect(() => {
    gameKeys.current = { press: pressGameKey, release: releaseGameKey };
  });

  const resume = () => {
    unlockSound?.();
    dispatch({ type: "resume", now: performance.now() });
  };
  const exit = () => {
    clearPendingBasketballScore();
    router.push("/game");
  };

  if (phase === "ready") return <ArcadeBasketballReady onStart={start} />;

  return (
    <section
      className={styles.frame}
      aria-label={t("title")}
      data-phase={phase}
      data-testid="arcade-basketball"
    >
      <header className={styles.header}>
        <div className={styles.score}>
          <span>
            {t("score")}
            {streak >= 2 && (
              <b className={styles.streak} data-testid="basketball-streak">
                {t("streak", { count: streak })}
              </b>
            )}
          </span>
          <BasketballFlipScore score={score} isPaused={phase === "paused"} />
        </div>
        <div className={styles.clock}>
          <span className="sr-only">{t("remainingTime")}</span>
          <span data-danger={remaining <= 5} data-testid="basketball-time">
            00:{String(remaining).padStart(2, "0")}
          </span>
        </div>
        <div className={styles.headerActions}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label={t("mute")}
            aria-pressed={isMuted}
            onClick={event => {
              toggleMuted();
              // 마우스·터치로 눌렀을 때는 이어서 누른 슛 키가 음소거를 다시 바꾸지 않게 한다.
              if (event.detail > 0) shootRef.current?.focus({ preventScroll: true });
            }}
          >
            {isMuted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            disabled={phase !== "round"}
            aria-label={t("pause")}
            onClick={pause}
          >
            <Pause aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className={styles.courtArea}>
        <div className={styles.court} onDragStart={event => event.preventDefault()}>
          <ArcadeBasketballCourt
            elapsedMs={elapsedMs}
            power={power}
            trayBalls={trayBalls}
            heldBall={heldBall}
            shots={shots}
          />
          {isActive && (
            <button
              ref={shootRef}
              type="button"
              className={styles.shoot}
              data-flow-ignore
              aria-label={t("shoot")}
              aria-describedby={instructionId}
              tabIndex={phase === "round" ? 0 : -1}
              onContextMenu={event => event.preventDefault()}
              onPointerDown={onPointerDown}
              onPointerUp={event => endPointerCharge(event, "release")}
              onPointerCancel={event => endPointerCharge(event, "cancel")}
              onLostPointerCapture={event => endPointerCharge(event, "cancel")}
              onKeyDown={onKeyDown}
              onKeyUp={onKeyUp}
              onBlur={() => {
                if (shotInput.current?.type === "key") endCharge("cancel");
              }}
            />
          )}
          {canPick &&
            trayBalls.map(side => {
              const { x, y } = getTrayBallPose(side);
              return (
                <button
                  key={side}
                  type="button"
                  className={styles.pickBall}
                  data-flow-ignore
                  style={{ left: `${x}%`, top: `${y}%` }}
                  aria-label={t(side === "left" ? "pickLeft" : "pickRight")}
                  aria-keyshortcuts={side === "left" ? "ArrowLeft" : "ArrowRight"}
                  onClick={() => pickBall(side)}
                />
              );
            })}
          {isActive && countdown > 0 && (
            <div className={styles.countdown} aria-hidden="true" data-testid="basketball-countdown">
              {countdown}
            </div>
          )}
          {isActive && (
            <div
              role="status"
              className={styles.feedback}
              data-outcome={feedback ?? undefined}
              data-testid="basketball-feedback"
            >
              {feedback === "basket" && <strong>+{feedbackShot?.points}</strong>}
              {feedback && <span>{t(feedbackShot?.isPerfect ? "perfect" : feedback)}</span>}
              {feedbackShot && feedbackShot.streak >= streakBonusStart && (
                <span>{t("streak", { count: feedbackShot.streak })}</span>
              )}
            </div>
          )}
          {phase === "finished" && (
            <BasketballResult
              score={score}
              previousBest={previousBest}
              stats={state.stats}
              onRestart={start}
              onExit={exit}
            />
          )}
        </div>
      </div>

      <footer className={styles.footer}>
        <div
          role="meter"
          aria-label={t("power")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(power * 100)}
          className={styles.meter}
          data-perfect={isInSweetSpot}
          style={{ "--charge": power } as CSSProperties}
        >
          {Array.from({ length: meterSegments }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              data-target={
                !!difficulty &&
                index >= difficulty.startSegment &&
                index < difficulty.startSegment + difficulty.segmentCount
              }
              data-filled={index < Math.floor(power * meterSegments)}
            />
          ))}
          {difficulty && (
            <i
              aria-hidden="true"
              className={styles.perfectMark}
              style={{ "--perfect": getPerfectPower(difficulty) } as CSSProperties}
            />
          )}
          {isCharging && <i aria-hidden="true" className={styles.marker} />}
        </div>
        {/* 끝난 판에는 집을 공이 없다. 코트 크기가 흔들리지 않게 자리는 남기고 안내만 숨긴다. */}
        <p id={instructionId} className={phase === "finished" ? "invisible" : undefined}>
          {t(heldBall ? "instruction" : trayBalls.length ? "pickInstruction" : "waitingForBall")}
          <span className="sr-only"> {t(heldBall ? "keyboardInstruction" : "pickKeyboard")}</span>
        </p>
      </footer>

      <Dialog open={phase === "paused"} onOpenChange={isOpen => !isOpen && resume()}>
        <DialogContent
          showCloseButton={false}
          onPointerDownOutside={event => event.preventDefault()}
          onCloseAutoFocus={event => {
            event.preventDefault();
            shootRef.current?.focus({ preventScroll: true });
          }}
        >
          <DialogTitle>{t("paused")}</DialogTitle>
          <DialogDescription>{t("pauseDescription")}</DialogDescription>
          <Button className={styles.primary} onClick={resume}>
            {t("resume")}
          </Button>
          <Button type="button" variant="outline" className={styles.exit} onClick={exit}>
            {game("exit")}
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
};
