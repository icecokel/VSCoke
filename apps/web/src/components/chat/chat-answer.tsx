"use client";

import { lazy, Suspense } from "react";

const loadChatAnswerRenderer = () => import("@/lib/chat-answer");

// 마크다운 파서는 답변이 화면에 있을 때만 필요하므로 첫 화면 번들에서 뺀다.
const MarkdownAnswer = lazy(async () => {
  const { renderChatAnswer } = await loadChatAnswerRenderer();
  return { default: ({ content }: { content: string }) => renderChatAnswer(content) };
});

/** 질문을 보낼 때 미리 불러 두면 답변이 도착했을 때 원문이 잠깐 보이는 일을 줄인다. */
export const preloadChatAnswer = (): void => {
  void loadChatAnswerRenderer();
};

export const ChatAnswer = ({ content }: { content: string }) => (
  <Suspense fallback={<p className="whitespace-pre-wrap">{content}</p>}>
    <MarkdownAnswer content={content} />
  </Suspense>
);
