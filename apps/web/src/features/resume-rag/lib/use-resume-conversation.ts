"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api-client";
import { chatRequestTimeoutMs } from "@/lib/chat-request-timeout";
import type { ResumeRagChatRequest, ResumeRagChatResponse, ResumeRagSource } from "../types";
import {
  createResumeConversation,
  deleteResumeConversation,
  loadResumeConversation,
  readResumeConversationAccess,
  storeResumeConversationAccess,
  toResumeChatLocale,
  type ResumeConversationAccess,
  type ResumeConversationChannel,
  type ResumeConversationTurn,
} from "./resume-conversation-client";
import {
  readPendingResumeQuestion,
  storePendingResumeQuestion,
  type PendingResumeQuestion,
} from "./resume-pending-question-storage";

// 대화 조회는 IP당 시간당 120회로 제한되므로 기다리는 100초 동안 25회를 넘지 않게 한다.
const answerPollIntervalMs = 4_000;

/** 답변을 받기 전에 화면을 벗어난 질문. 서버는 그사이에도 답변을 만들어 대화에 저장한다. */
export type LeftResumeQuestion =
  | { status: "waiting" | "failed"; question: string }
  | { status: "answered"; question: string; turn: ResumeConversationTurn };

export type ResumeConversationMessage =
  | { id: string; role: "user"; content: string }
  | {
      id: string;
      role: "assistant";
      content: string;
      grounded: boolean;
      sources: ResumeRagSource[];
    };

export const toResumeConversationMessages = (
  turns: ResumeConversationTurn[],
): ResumeConversationMessage[] =>
  turns.flatMap((turn): ResumeConversationMessage[] => [
    { id: `${turn.id}-user`, role: "user", content: turn.question },
    {
      id: `${turn.id}-assistant`,
      role: "assistant",
      content: turn.answer,
      grounded: turn.grounded,
      sources: turn.sources,
    },
  ]);

export const useResumeConversation = (
  channel: ResumeConversationChannel,
  locale: string,
  resumeKey = "pe",
) => {
  const apiLocale = toResumeChatLocale(locale);
  const access = useRef<ResumeConversationAccess | null>(null);
  const pending = useRef<{ question: string; requestId: string } | null>(null);
  const generation = useRef(0);
  const busy = useRef(false);
  const restoring = useRef(true);
  const isMounted = useRef(true);
  const [isRestoring, setIsRestoring] = useState(true);
  const [isWorking, setIsWorking] = useState(false);
  const [restoreError, setRestoreError] = useState<unknown>(null);
  const [memoryOnly, setMemoryOnly] = useState(false);
  const [restoredTurns, setRestoredTurns] = useState<ResumeConversationTurn[] | null>(null);
  const [leftQuestion, setLeftQuestion] = useState<LeftResumeQuestion | null>(null);

  const followLeftQuestion = useCallback(
    async (saved: ResumeConversationAccess, left: PendingResumeQuestion, current: number) => {
      const { question, requestId } = left;
      const finish = (result: LeftResumeQuestion) => {
        storePendingResumeQuestion(channel, apiLocale, null, resumeKey);
        busy.current = false;
        setIsWorking(false);
        setLeftQuestion(result);
      };

      // 실패한 뒤 다시 보낼 때 같은 요청 ID를 써야 늦게 저장된 답변을 그대로 받는다.
      pending.current = { question, requestId };
      let isLastCheck = left.waitUntil <= Date.now();
      if (!isLastCheck) {
        busy.current = true;
        setIsWorking(true);
        setLeftQuestion({ status: "waiting", question });
      }
      while (!isLastCheck) {
        await new Promise(resolve => window.setTimeout(resolve, answerPollIntervalMs));
        if (generation.current !== current) return;
        // 떠난 화면이 먼저 결과를 받으면 기록을 지우거나 기한을 당긴다. 조회하기 전에 확인해야
        // 막 저장된 답변을 마지막 조회에서 찾는다.
        const stored = readPendingResumeQuestion(channel, apiLocale, resumeKey);
        isLastCheck = (stored?.waitUntil ?? 0) <= Date.now();
        const history = await loadResumeConversation(saved, channel, apiLocale, resumeKey).catch(
          () => null,
        );
        if (generation.current !== current) return;
        const turn = history?.turns.find(item => item.requestId === requestId);
        if (history && turn) {
          pending.current = null;
          setRestoredTurns(history.turns);
          finish({ status: "answered", question, turn });
          return;
        }
      }
      finish({ status: "failed", question });
    },
    [apiLocale, channel, resumeKey],
  );

  const restore = useCallback(async () => {
    const current = ++generation.current;
    busy.current = false;
    setIsWorking(false);
    restoring.current = true;
    setIsRestoring(true);
    setRestoreError(null);
    setRestoredTurns(null);
    setLeftQuestion(null);
    pending.current = null;
    const saved = readResumeConversationAccess(channel, apiLocale, resumeKey);
    access.current = saved;
    try {
      const history = saved
        ? await loadResumeConversation(saved, channel, apiLocale, resumeKey)
        : null;
      if (generation.current !== current) return;
      const turns = history?.turns ?? [];
      setRestoredTurns(turns);
      const left = readPendingResumeQuestion(channel, apiLocale, resumeKey);
      if (!left) return;
      if (
        saved?.id === left.conversationId &&
        !turns.some(turn => turn.requestId === left.requestId)
      )
        void followLeftQuestion(saved, left, current);
      else storePendingResumeQuestion(channel, apiLocale, null, resumeKey);
    } catch (error) {
      if (generation.current !== current) return;
      if (error instanceof ApiError && error.status === 404) {
        access.current = null;
        storeResumeConversationAccess(channel, apiLocale, null, resumeKey);
        storePendingResumeQuestion(channel, apiLocale, null, resumeKey);
        setRestoredTurns([]);
      } else {
        setRestoreError(error);
      }
    } finally {
      if (generation.current === current) {
        restoring.current = false;
        setIsRestoring(false);
      }
    }
  }, [apiLocale, channel, resumeKey, followLeftQuestion]);

  useEffect(() => {
    isMounted.current = true;
    void restore();
    return () => {
      generation.current += 1;
      isMounted.current = false;
    };
  }, [restore]);

  const send = useCallback(
    async <T extends ResumeRagChatResponse>(
      question: string,
      submit: (request: ResumeRagChatRequest, token?: string) => Promise<T>,
    ): Promise<T> => {
      if (restoring.current || busy.current || restoreError)
        throw new Error("Conversation is not ready");
      busy.current = true;
      setIsWorking(true);
      const current = generation.current;
      if (pending.current?.question !== question) {
        pending.current = { question, requestId: crypto.randomUUID() };
      }
      const requestId = pending.current.requestId;
      // 먼저 떠난 화면이 나중에 보낸 질문의 기록까지 바꾸지 않게 요청 ID를 확인한다.
      const settlePending = (waitUntil?: number) => {
        const stored = readPendingResumeQuestion(channel, apiLocale, resumeKey);
        if (stored?.requestId !== requestId) return;
        storePendingResumeQuestion(
          channel,
          apiLocale,
          waitUntil === undefined ? null : { ...stored, waitUntil },
          resumeKey,
        );
      };
      try {
        let currentAccess = access.current;
        if (!currentAccess) {
          currentAccess = await createResumeConversation(channel, apiLocale, resumeKey);
          // 그사이 화면을 벗어났어도 질문은 보낸다. 돌아오면 저장한 접근 정보로 답변을 이어받는다.
          const isStored = storeResumeConversationAccess(
            channel,
            apiLocale,
            currentAccess,
            resumeKey,
          );
          if (generation.current === current) {
            access.current = currentAccess;
            setMemoryOnly(!isStored);
          }
        }
        storePendingResumeQuestion(
          channel,
          apiLocale,
          {
            conversationId: currentAccess.id,
            requestId,
            question,
            waitUntil: Date.now() + chatRequestTimeoutMs,
          },
          resumeKey,
        );
        const result = await submit(
          {
            question,
            locale: apiLocale,
            ...(channel === "resume" ? { resumeKey } : {}),
            conversationId: currentAccess.id,
            requestId,
          },
          currentAccess.token,
        );
        // 떠난 화면은 결과를 그대로 받아 처리 결과를 집계한다. 다른 대화로 바뀐 화면에는 섞지 않는다.
        if (generation.current !== current && isMounted.current)
          throw new Error("Conversation scope changed");
        if (result.conversationId !== currentAccess.id || result.requestId !== requestId) {
          throw new Error("Conversation response does not match the request");
        }
        settlePending();
        pending.current = null;
        return result;
      } catch (error) {
        // 서버가 답변 없이 끝낸 질문이다. 보고 있는 화면은 오류를 바로 알리고, 떠난 화면은
        // 돌아왔을 때 더 기다리지 않게 기한만 당긴다.
        if (error instanceof ApiError) settlePending(isMounted.current ? undefined : Date.now());
        if (generation.current === current && error instanceof ApiError && error.status === 404)
          setRestoreError(error);
        throw error;
      } finally {
        if (generation.current === current) {
          busy.current = false;
          setIsWorking(false);
        }
      }
    },
    [apiLocale, channel, resumeKey, restoreError],
  );

  const reset = useCallback(async (): Promise<boolean> => {
    if (busy.current || restoring.current) return false;
    busy.current = true;
    setIsWorking(true);
    try {
      if (access.current) {
        try {
          await deleteResumeConversation(access.current);
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 404)) throw error;
        }
      }
      generation.current += 1;
      access.current = null;
      pending.current = null;
      storeResumeConversationAccess(channel, apiLocale, null, resumeKey);
      storePendingResumeQuestion(channel, apiLocale, null, resumeKey);
      setRestoredTurns([]);
      setLeftQuestion(null);
      setRestoreError(null);
      setMemoryOnly(false);
      return true;
    } catch (error) {
      setRestoreError(error);
      return false;
    } finally {
      busy.current = false;
      setIsWorking(false);
    }
  }, [apiLocale, channel, resumeKey]);

  return {
    send,
    reset,
    restore,
    restoredTurns,
    leftQuestion,
    isRestoring,
    isWorking,
    restoreError,
    memoryOnly,
  };
};
