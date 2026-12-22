"use client";

import { useEffect, useRef } from "react";

/** 질문을 보냈을 때와 답변이 도착했을 때 그 질문부터 보이게 스크롤한다. 마지막 질문에 ref를 건다. */
export const useLatestQuestionScroll = (isAnswering: boolean) => {
  const latestQuestionRef = useRef<HTMLDivElement>(null);
  const wasAnswering = useRef(false);

  useEffect(() => {
    const element = latestQuestionRef.current;
    const hasJustAnswered = wasAnswering.current && !isAnswering;
    wasAnswering.current = isAnswering;
    if (!element || !(isAnswering || hasJustAnswered)) return;

    // 기다리는 동안 다른 곳을 보러 옮겨 갔으면 답변이 와도 화면을 되돌리지 않는다.
    const { top, bottom } = element.getBoundingClientRect();
    if (hasJustAnswered && (bottom < 0 || top > window.innerHeight)) return;
    element.scrollIntoView({ block: "start" });
  }, [isAnswering]);

  return latestQuestionRef;
};
