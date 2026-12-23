"use client";

import { trackUsageEvent } from "@/lib/usage-analytics";

import { ResumeConversationToolbar } from "@/features/resume-rag/components/resume-conversation-toolbar";
import {
  useResumeConversation,
  toResumeConversationMessages,
} from "@/features/resume-rag/lib/use-resume-conversation";
import { FormEvent, useEffect, useId, useReducer, useRef, useState } from "react";
import { ArrowUp, ChevronRight, Clock, RefreshCw, Send, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useCustomRouter } from "@/hooks/use-custom-router";
import { useLatestQuestionScroll } from "@/hooks/use-latest-question-scroll";
import { ChatComposerMeta } from "@/components/chat/chat-composer-meta";
import {
  getChatComposerKeyAction,
  isChatQuestionSendable,
  isChatQuestionTooLong,
} from "@/lib/chat-composer";
import { readStoredChatRateLimit, storeChatRateLimit } from "@/lib/chat-rate-limit-storage";
import { groupChatSources, getChatSourceLabel, getChatSourceLink } from "@/lib/chat-sources";
import { ChatAnswer, preloadChatAnswer } from "@/components/chat/chat-answer";
import { CustomLink } from "@/components/custom-link";
import type { MainChatSource } from "../types";
import {
  askMainChat,
  getMainChatModel,
  getModelLabel,
  readMainChatRateLimitFromError,
} from "../lib/main-chat-service";
import {
  canSubmitMainChat,
  createInitialMainChatState,
  mainChatReducer,
} from "../lib/main-chat-state";

const navigationItems = [
  { id: "readme", path: "/readme" },
  { id: "game", path: "/game" },
  { id: "blog", path: "/blog/dashboard" },
] as const;

const guideItems = ["projects", "tech", "problemSolving", "career", "collaboration"] as const;

const MainChatSources = ({ sources }: { sources: readonly MainChatSource[] }) => {
  const t = useTranslations("home.mainChat");
  const groups = groupChatSources(sources);
  if (groups.length === 0) return null;

  return (
    <div className="mt-4 border-t border-gray-800 pt-3">
      <p className="text-xs font-medium text-gray-300">{t("sources", { count: groups.length })}</p>
      <ul className="mt-2 space-y-1 text-xs text-gray-200">
        {groups.map(({ source, referenceNumbers }) => {
          const label = getChatSourceLabel(source);
          const link = getChatSourceLink(source);
          return (
            <li key={referenceNumbers[0]} className="break-words">
              <span className="mr-1 text-gray-300">
                {referenceNumbers.map(number => `[${number}]`).join(" ")}
              </span>
              {link?.kind === "inferred" ? (
                <CustomLink
                  href={link.href}
                  title={label}
                  className="text-blue-100 underline-offset-2 hover:underline"
                >
                  {label}
                </CustomLink>
              ) : link ? (
                <a href={link.href} className="text-blue-100 underline-offset-2 hover:underline">
                  {label}
                </a>
              ) : (
                <span>{label}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const MainChat = () => {
  const locale = useLocale();
  const apiLocale = locale === "en-US" || locale === "ja-JP" ? locale : "ko-KR";
  const t = useTranslations("home.mainChat");
  const conversation = useResumeConversation("main", apiLocale);
  const { restoredTurns, leftQuestion } = conversation;
  const { push, prefetch } = useCustomRouter();
  const [state, dispatch] = useReducer(mainChatReducer, undefined, createInitialMainChatState);
  const [question, setQuestion] = useState("");
  const [model, setModel] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);
  const latestQuestionRef = useLatestQuestionScroll(state.status === "submitting");
  const lengthMessageId = useId();
  const isQuestionTooLong = isChatQuestionTooLong(question);
  const canSubmit =
    isChatQuestionSendable(question) &&
    canSubmitMainChat(state) &&
    !conversation.isRestoring &&
    !conversation.restoreError;

  useEffect(() => {
    if (restoredTurns === null) return;
    dispatch({ type: "restore", messages: toResumeConversationMessages(restoredTurns) });
    if (!leftQuestion || leftQuestion.status === "answered") return;

    // 답변을 기다리다 떠났던 질문은 방금 보낸 것처럼 이어서 보여준다.
    const { question: unanswered, status } = leftQuestion;
    dispatch({
      type: "submit",
      messageId: "user-unanswered",
      question: unanswered,
      submittedAt: new Date(),
    });
    if (status === "failed") {
      dispatch({ type: "reject", error: undefined });
      setQuestion(current => current || unanswered);
    }
  }, [restoredTurns, leftQuestion]);

  useEffect(() => {
    // 확인하지 못한 모델은 추측해 보여 주지 않고 표시를 비운다.
    getMainChatModel()
      .then(setModel)
      .catch(() => setModel(null));
  }, []);

  useEffect(() => {
    const storedRateLimit = readStoredChatRateLimit("main");
    if (!storedRateLimit) return;
    dispatch({ type: "rate-limit-restore", rateLimit: storedRateLimit, occurredAt: new Date() });
  }, []);

  useEffect(() => {
    if (state.rateLimit) storeChatRateLimit("main", state.rateLimit);
  }, [state.rateLimit]);

  useEffect(() => {
    if (state.status !== "rate-limited" || !state.rateLimit) return;

    const { resetAt } = state.rateLimit;
    const timeoutId = window.setTimeout(
      () => dispatch({ type: "rate-limit-reset", occurredAt: resetAt }),
      Math.max(0, resetAt.getTime() - Date.now()),
    );

    return () => window.clearTimeout(timeoutId);
  }, [state.status, state.rateLimit]);

  const submitQuestion = async (rawQuestion: string) => {
    const trimmedQuestion = rawQuestion.trim();

    if (
      !isChatQuestionSendable(trimmedQuestion) ||
      isSubmittingRef.current ||
      !canSubmitMainChat(state) ||
      conversation.isRestoring ||
      conversation.restoreError
    )
      return;

    isSubmittingRef.current = true;
    const submittedAt = new Date();
    const path = window.location.pathname;
    void trackUsageEvent("chat_submitted", "main_chat", { path });
    const messageId = `user-${submittedAt.getTime()}`;

    dispatch({ type: "submit", messageId, question: trimmedQuestion, submittedAt });
    setQuestion("");

    try {
      preloadChatAnswer();
      const result = await conversation.send(trimmedQuestion, askMainChat);
      void trackUsageEvent("chat_completed", "main_chat", {
        path,
        durationMs: Date.now() - submittedAt.getTime(),
      });

      dispatch({
        type: "resolve",
        messageId: `assistant-${Date.now()}`,
        result,
      });
    } catch (error) {
      void trackUsageEvent("chat_failed", "main_chat", {
        path,
        durationMs: Date.now() - submittedAt.getTime(),
      });
      dispatch({
        type: "reject",
        error,
        rateLimit: readMainChatRateLimitFromError(error),
      });
      // 보내지 못한 질문을 고쳐 다시 보낼 수 있게 입력창에 되돌린다.
      setQuestion(current => current || trimmedQuestion);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  const isEmpty = state.messages.length === 0;
  const latestQuestionId = state.messages.findLast(({ role }) => role === "user")?.id;
  const isRateLimited = state.status === "rate-limited" && !canSubmitMainChat(state);
  const resetAt =
    state.rateLimit?.remaining === 0
      ? new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(
          state.rateLimit.resetAt,
        )
      : null;

  return (
    <main className="min-h-full bg-gray-950 text-gray-100">
      <section className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-4xl flex-col px-4 py-8 md:px-6 md:py-12">
        <header className="border-b border-gray-800 pb-4">
          {/* 모델 이름이 늦게 나와도 제목이 줄바꿈되거나 본문이 밀리지 않게 짧은 첫 줄에 둔다. */}
          <div className="flex items-center justify-between gap-3 text-xs">
            <p className="font-semibold tracking-[0.24em] text-blue-200">VSCOKE</p>
            {model && (
              <span
                className="flex min-w-0 items-center gap-1.5 text-gray-400"
                data-testid="main-chat-model"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-blue-300" />
                <span className="truncate">{getModelLabel(model)}</span>
              </span>
            )}
          </div>
          <h1 className="mt-1 text-lg font-semibold text-gray-100">{t("workspaceTitle")}</h1>
        </header>
        <ResumeConversationToolbar
          isRestoring={conversation.isRestoring}
          isWorking={conversation.isWorking}
          hasError={Boolean(conversation.restoreError)}
          memoryOnly={conversation.memoryOnly}
          onRestore={conversation.restore}
          onReset={async () => {
            if (await conversation.reset()) setQuestion("");
          }}
        />

        <div className="flex flex-1 flex-col justify-center py-8 md:py-10">
          {isEmpty ? (
            <div className="animate-in fade-in-0 slide-in-from-bottom-2 duration-500">
              <div className="max-w-2xl">
                <div className="mb-5 flex size-10 items-center justify-center rounded-full bg-blue-300/10 text-blue-200">
                  <Sparkles className="size-5" />
                </div>
                <h2 className="text-3xl font-semibold tracking-tight text-white md:text-5xl">
                  {t("title")}
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-6 text-gray-400 md:text-base">
                  {t("description")}
                </p>
              </div>

              <nav className="mt-8 flex flex-wrap gap-2" aria-label={t("navigationLabel")}>
                {navigationItems.map(item => (
                  <Button
                    key={item.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full border-gray-700 bg-gray-900 px-3 text-gray-200 hover:border-blue-300 hover:bg-blue-300/10 hover:text-blue-100"
                    onClick={() => push(item.path)}
                    onMouseEnter={() => prefetch(item.path)}
                    onFocus={() => prefetch(item.path)}
                  >
                    {t(`navigation.${item.id}`)}
                    <ChevronRight className="size-3.5" />
                  </Button>
                ))}
              </nav>

              <div className="mt-10 border-t border-gray-800 pt-5">
                <h3 className="text-sm font-medium text-gray-200">{t("guideTitle")}</h3>
                <ul className="mt-3 grid gap-x-8 gap-y-2 text-sm text-gray-400 sm:grid-cols-2">
                  {guideItems.map(item => (
                    <li key={item} className="flex items-start gap-2">
                      <ArrowUp className="mt-1 size-3 -rotate-45 text-blue-300" />
                      <span>{t(`guide.${item}`)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {state.messages.map(message =>
                message.role === "user" ? (
                  <div
                    key={message.id}
                    ref={message.id === latestQuestionId ? latestQuestionRef : undefined}
                    className="ml-auto max-w-[85%] scroll-mt-4 text-right md:max-w-[70%]"
                  >
                    <p className="mb-2 text-xs font-medium text-gray-400">{t("you")}</p>
                    <p className="inline-block max-w-full rounded-2xl rounded-tr-sm bg-blue-300 px-4 py-3 text-left text-sm font-medium break-words whitespace-pre-wrap text-white">
                      {message.content}
                    </p>
                  </div>
                ) : (
                  <article key={message.id} className="max-w-3xl border-l border-blue-300/60 pl-4">
                    <p className="text-xs font-medium text-blue-200">VSCOKE</p>
                    <div className="mt-2 space-y-3 text-sm leading-7 break-words text-gray-200 md:text-base">
                      <ChatAnswer content={message.content} />
                    </div>
                    <MainChatSources sources={message.sources} />
                  </article>
                ),
              )}

              {state.status === "submitting" ? (
                <div className="flex items-center gap-2 text-sm text-gray-400" aria-live="polite">
                  <span className="size-2 animate-pulse rounded-full bg-blue-300" />
                  {t("pending")}
                </div>
              ) : null}

              {state.failure ? (
                <div
                  className="border-l border-red-400/70 bg-red-950/20 px-4 py-3 text-sm text-red-100"
                  role="alert"
                >
                  <p>{t(`failure.${state.failure.kind}`)}</p>
                  {state.failure.retryable ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-2 h-8 px-0 text-red-200 hover:bg-transparent hover:text-red-50"
                      onClick={() => void submitQuestion(state.failure?.question ?? "")}
                    >
                      <RefreshCw className="size-3.5" />
                      {t("retry")}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="border-t border-gray-800 pt-4">
          {state.rateLimit ? (
            <p className="mb-2 flex items-center gap-1.5 text-xs text-gray-400" aria-live="polite">
              <Clock className="size-3.5" />
              {t("rateLimit.remaining", { count: state.rateLimit.remaining })}
              {resetAt ? (
                <>
                  <span aria-hidden="true"> · </span>
                  {t("rateLimit.nextAvailable", { time: resetAt })}
                </>
              ) : null}
            </p>
          ) : null}
          <form className="flex items-end gap-2" onSubmit={handleSubmit}>
            <Textarea
              value={question}
              rows={1}
              disabled={isRateLimited || conversation.isRestoring}
              placeholder={t("placeholder")}
              aria-label={t("placeholder")}
              aria-invalid={isQuestionTooLong || undefined}
              aria-describedby={lengthMessageId}
              className="max-h-36 min-h-12 resize-none field-sizing-content border-gray-700 bg-gray-900 px-4 py-3 text-sm text-gray-100 placeholder:text-gray-400 focus-visible:border-blue-300 focus-visible:ring-blue-300/20"
              onChange={event => setQuestion(event.target.value)}
              onKeyDown={event => {
                const action = getChatComposerKeyAction({
                  key: event.key,
                  shiftKey: event.shiftKey,
                  isComposing: event.nativeEvent.isComposing,
                  keyCode: event.nativeEvent.keyCode,
                });
                if (!action) return;

                event.preventDefault();
                if (action === "submit" && canSubmit) void submitQuestion(question);
              }}
            />
            <Button
              type="submit"
              size="icon"
              disabled={!canSubmit}
              className="size-12 shrink-0 bg-blue-300 text-white hover:bg-blue-200 disabled:bg-gray-800 disabled:text-gray-400"
              aria-label={t("send")}
            >
              <Send className="size-4" />
            </Button>
          </form>
          <ChatComposerMeta
            question={question}
            lengthMessageId={lengthMessageId}
            className="mt-2 pr-14"
          />
        </div>
      </section>
    </main>
  );
};
