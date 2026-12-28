"use client";

import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCustomRouter } from "@/hooks/use-custom-router";
import { useGame } from "@/contexts/game-context";
import { trackUsageEvent } from "@/lib/usage-analytics";
import { GameReadyScreen } from "./game-ready-screen";
import { ResultScreen } from "./result-screen";
import { SkyDropBoard } from "./sky-drop-board";
import { SkyDropTile } from "./sky-drop-block-art";
import {
  createSkyDropState,
  findSkyDropOverflows,
  getSkyDropStage,
  skyDropReducer,
} from "./sky-drop-engine";
import { skyDropFontClass } from "./sky-drop-fonts";
import { SkyDropHud } from "./sky-drop-hud";
import { skyDropStageKeys } from "./sky-drop-icons";
import { readSkyDropMuted, resolveTrappedFocus, writeSkyDropMuted } from "./sky-drop-preferences";
import { SkyDropScene } from "./sky-drop-scene";
import { clearSkyDropPendingScore, parsePendingSkyDropScore } from "./sky-drop-storage";
import { useSkyDropSound } from "./use-sky-drop-sound";
import styles from "./sky-drop.module.css";

// 글자를 입력하거나 메뉴·대화상자를 쓰는 동안에는 그쪽 키 조작이 우선이다. 일시정지 창은 Esc로 닫는다.
const ownKeyboardSelector =
  'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]:not([aria-labelledby="sky-drop-paused"]), [role="alertdialog"]';

export const SkyDropGame = () => {
  const path = `/${useLocale()}/game/sky-drop`;
  const game = useTranslations("Game");
  const t = useTranslations("Game.skyDrop");
  const router = useCustomRouter();
  const { setGamePlaying, skyDropSession } = useGame();
  const [state, dispatch] = useReducer(
    skyDropReducer,
    undefined,
    () => skyDropSession.current ?? createSkyDropState(),
  );
  const [isRestored, setIsRestored] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const exitRef = useRef<HTMLButtonElement>(null);
  const unlockSound = useSkyDropSound(state.feedback, isMuted);
  const hasActiveGame = useRef(state.status === "paused" || state.status === "playing");

  useEffect(() => {
    skyDropSession.current =
      state.status === "playing"
        ? { ...state, status: "paused" }
        : state.status === "paused"
          ? state
          : null;
  }, [skyDropSession, state]);

  useEffect(() => {
    if (state.status === "over" && hasActiveGame.current) {
      hasActiveGame.current = false;
      void trackUsageEvent("game_completed", "sky_drop", { path, durationMs: state.elapsedMs });
    }
  }, [state.status, state.elapsedMs, path]);

  useEffect(() => {
    try {
      const pending = parsePendingSkyDropScore(localStorage.getItem("pendingScore"), Date.now());
      if (pending) dispatch({ type: "restore", score: pending.score, playTime: pending.playTime });
      else clearSkyDropPendingScore();
    } catch {
      // 저장소 접근 실패는 새 게임을 막지 않는다.
    }
    // 음소거는 사용자 설정이라 새로고침 뒤에도 유지한다. SSR 불일치를 피하려고 마운트 뒤에 읽는다.
    setIsMuted(readSkyDropMuted());
    setIsRestored(true);
  }, []);

  useEffect(() => {
    setGamePlaying(state.status !== "ready");
    return () => setGamePlaying(false);
  }, [state.status, setGamePlaying]);

  useEffect(() => {
    if (state.status === "playing") contentRef.current?.focus({ preventScroll: true });
    if (state.status === "paused") resumeRef.current?.focus({ preventScroll: true });
  }, [state.status]);

  useEffect(() => {
    if (state.status !== "playing") return;
    // 이동·소멸은 CSS가 처리한다. React는 100ms 단위 논리 틱만 갱신한다.
    const timer = window.setInterval(() => dispatch({ type: "tick", now: performance.now() }), 100);
    const pause = () => dispatch({ type: "pause", now: performance.now() });
    const pauseWhenHidden = () => {
      if (document.hidden) pause();
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    // 다른 창이나 앱으로 가면 탭은 보이는 채로 남는다. 그동안 블록이 쌓여 판이 끝나지 않게 멈춘다.
    window.addEventListener("blur", pause);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      window.removeEventListener("blur", pause);
    };
  }, [state.status]);

  // 새 줄은 100ms 틱 사이에도 내려온다. 그 순간 바로 그려야 안전 표시를 보고 놓은 블록으로 끝나지 않는다.
  const spawnDueAt = state.lastTickAt + state.nextSpawnAt - state.elapsedMs;
  useEffect(() => {
    if (state.status !== "playing") return;
    const timer = window.setTimeout(
      // 타이머가 조금 일찍 울려도 줄이 내려오게 예정 시각 이상으로 맞춘다.
      () => dispatch({ type: "tick", now: Math.max(performance.now(), spawnDueAt) }),
      spawnDueAt - performance.now(),
    );
    return () => clearTimeout(timer);
  }, [state.status, spawnDueAt]);

  const start = useCallback(() => {
    hasActiveGame.current = true;
    void trackUsageEvent("game_started", "sky_drop", { path });
    clearSkyDropPendingScore();
    unlockSound();
    dispatch({ type: "start", seed: Math.floor(Math.random() * 2 ** 32), now: performance.now() });
  }, [unlockSound, path]);
  const select = useCallback((column: number) => {
    dispatch({ type: "select", column, now: performance.now() });
  }, []);
  // 손을 뗄 때까지 기다리면 누른 시간만큼 늦고, 두 엄지가 겹치면 브라우저가 click을 아예 보내지
  // 않는다. 누르는 순간 처리하고, 뒤따라오는 같은 누름의 click은 버린다.
  const isPressHandled = useRef(false);
  const press = useCallback(
    (column: number) => {
      isPressHandled.current = true;
      select(column);
    },
    [select],
  );
  // 판을 끝낸 누름의 click은 그 자리에 새로 나타난 결과 화면 버튼으로 갈 수 있어 게임 전체에서 막는다.
  // 키보드와 보조 기술의 click은 누름 없이 오고 detail이 0이라 그대로 통과한다.
  const dropHandledClick = (event: MouseEvent<HTMLElement>) => {
    if (!isPressHandled.current || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const resume = useCallback(() => {
    unlockSound();
    dispatch({ type: "resume", now: performance.now() });
  }, [unlockSound]);

  // 게임 바깥을 눌러 포커스가 빠져도 판은 계속 진행되므로 조작 키는 화면 전체에서 받는다.
  useEffect(() => {
    if (state.status !== "playing" && state.status !== "paused") return;

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      if (event.target instanceof Element && event.target.closest(ownKeyboardSelector)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (state.status === "playing") dispatch({ type: "pause", now: performance.now() });
        else resume();
        return;
      }
      const column = ["KeyQ", "KeyW", "KeyE"].indexOf(event.code);
      if (state.status === "playing" && column >= 0) {
        event.preventDefault();
        select(column);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state.status, select, resume]);
  const exit = () => {
    skyDropSession.current = null;
    clearSkyDropPendingScore();
    router.push("/game");
  };
  const toggleMuted = () => {
    setIsMuted(value => {
      writeSkyDropMuted(!value);
      return !value;
    });
  };
  // 일시정지 중에는 포커스가 오버레이 밖(페이지 다른 요소)으로 나가지 않게 가둔다.
  const onPausedKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const target = resolveTrappedFocus({
      shiftKey: event.shiftKey,
      active: document.activeElement,
      first: resumeRef.current,
      last: exitRef.current,
    });
    if (!target) return;
    event.preventDefault();
    target.focus();
  };
  // 제출용 시간은 초를 올림한 값이다. 복원한 판이 겪지 않은 시간대로 넘어가 보이지 않게 1ms를 뺀다.
  const survivedMs = state.elapsedMs || Math.max(0, (state.restoredPlayTime ?? 0) * 1000 - 1);
  const stage = getSkyDropStage(survivedMs);

  return (
    <section
      className={`${styles.frame} ${skyDropFontClass}`}
      aria-label={t("title")}
      data-testid="sky-drop-game"
      data-state={state.status}
      data-stage={skyDropStageKeys[stage]}
      onPointerDownCapture={() => {
        isPressHandled.current = false;
      }}
      onClickCapture={dropHandledClick}
    >
      <SkyDropScene />
      <div ref={contentRef} className={styles.content} tabIndex={-1}>
        {state.status === "ready" ? (
          <GameReadyScreen onStart={start} isReady={isRestored} />
        ) : state.status === "over" ? (
          <ResultScreen
            score={state.score}
            gameName="sky-drop"
            onRestart={start}
            survivedMs={survivedMs}
            overflowColumns={findSkyDropOverflows(state)}
            playTime={
              state.elapsedMs > 0
                ? Math.max(1, Math.ceil(state.elapsedMs / 1000))
                : (state.restoredPlayTime ?? 1)
            }
          />
        ) : (
          <div className={styles.play}>
            <SkyDropHud
              state={state}
              stage={stage}
              isMuted={isMuted}
              onToggleMuted={toggleMuted}
              onPause={() => dispatch({ type: "pause", now: performance.now() })}
            />
            <SkyDropBoard state={state} onPress={press} onSelect={select} />
            {state.status === "paused" && (
              <div
                className={styles.paused}
                role="dialog"
                aria-modal="true"
                aria-labelledby="sky-drop-paused"
                data-testid="sky-drop-paused"
                onKeyDown={onPausedKeyDown}
              >
                <div className={styles.pausedCard}>
                  <span className={styles.pausedFriend} aria-hidden="true">
                    <SkyDropTile color={1} />
                  </span>
                  <h2 id="sky-drop-paused">{t("paused")}</h2>
                  <p>{t("pausedHint")}</p>
                  <Button
                    ref={resumeRef}
                    type="button"
                    onClick={resume}
                    className={styles.primaryButton}
                  >
                    <Play aria-hidden="true" />
                    {t("resume")}
                  </Button>
                  <Button
                    ref={exitRef}
                    type="button"
                    variant="ghost"
                    onClick={exit}
                    className={styles.quietButton}
                  >
                    <ArrowLeft aria-hidden="true" />
                    {game("exit")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
