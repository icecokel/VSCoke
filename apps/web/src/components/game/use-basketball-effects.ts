"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BasketballState } from "./arcade-basketball-engine";
import { getBasketballCues, type BasketballCue } from "./basketball-cues";
import { playBasketballCue } from "./basketball-synth";

const mutedKey = "vscoke-arcade-basketball-muted";

const readMuted = (): boolean => {
  try {
    return localStorage.getItem(mutedKey) === "1";
  } catch {
    return false;
  }
};

const getVibration = (cue: BasketballCue): number | number[] | null => {
  switch (cue.kind) {
    case "throw":
      return 10;
    case "rim":
    case "board":
      return 25;
    case "score":
      return cue.isPerfect ? [30, 30, 60] : 40;
    case "finish":
      return 200;
    default:
      return null;
  }
};

/** 판의 변화를 효과음과 진동으로 알린다. 음소거는 둘 다 끈다. */
export const useBasketballEffects = (state: BasketballState) => {
  const [isMuted, setIsMuted] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const previousState = useRef(state);

  useEffect(() => {
    setIsMuted(readMuted());
    return () => {
      void contextRef.current?.close().catch(() => undefined);
      contextRef.current = null;
    };
  }, []);

  // 브라우저는 사용자 입력 안에서 시작한 소리만 허용한다. 전화 등으로 끊긴 소리도 여기서 되살린다.
  const unlockSound = useCallback(() => {
    try {
      contextRef.current ??= new AudioContext();
      if (contextRef.current.state !== "running") {
        void contextRef.current.resume().catch(() => undefined);
      }
    } catch {
      // 소리를 낼 수 없는 환경에서도 게임은 그대로 진행한다.
    }
  }, []);

  const toggleMuted = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) unlockSound();
    try {
      localStorage.setItem(mutedKey, nextMuted ? "1" : "0");
    } catch {
      // 저장 공간에 접근할 수 없어도 이번 방문의 음소거는 유지한다.
    }
  };

  useEffect(() => {
    const cues = getBasketballCues(previousState.current, state);
    previousState.current = state;
    if (isMuted) return;
    for (const cue of cues) {
      const context = contextRef.current;
      if (context?.state === "running") playBasketballCue(context, cue);
      const vibration = getVibration(cue);
      if (vibration !== null) navigator.vibrate?.(vibration);
    }
  }, [state, isMuted]);

  return { isMuted, toggleMuted, unlockSound: isMuted ? undefined : unlockSound };
};
