"use client";

import { ChatAnswer, preloadChatAnswer } from "@/components/chat/chat-answer";
import { ResumeConversationToolbar } from "./resume-conversation-toolbar";
import {
  useResumeConversation,
  toResumeConversationMessages,
} from "../lib/use-resume-conversation";
import { createResumeRagChatStorageKey } from "../lib/resume-rag-chat-storage";
import { FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ChevronRight,
  Clock,
  DatabaseZap,
  FileWarning,
  FileText,
  Loader2,
  RefreshCw,
  SearchX,
  Send,
  ShieldAlert,
  TextCursorInput,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api-client";
import {
  trackResumeRagChatCompleted,
  trackResumeRagChatComposerFocused,
  trackResumeRagChatFailed,
  trackResumeRagChatSubmitted,
  trackResumeRagChatSuggestionSelected,
  trackResumeRagChatTopicExpanded,
  type ResumeRagChatFailureReason,
} from "../lib/resume-rag-chat-analytics";
import {
  askResumeRag,
  readResumeRagRateLimitFromError,
  ResumeRagContractError,
  type ResumeRagRateLimit,
} from "../lib/resume-rag-service";
import { readResumeRagChat } from "../lib/resume-rag-chat-storage";
import type { ResumeRagSource } from "../types";
import { ResumeRagRateLimitStatus } from "./resume-rag-rate-limit-status";
import { groupChatSources, getChatSourceLabel, getChatSourceLink } from "@/lib/chat-sources";
import { CustomLink } from "@/components/custom-link";
import { useLatestQuestionScroll } from "@/hooks/use-latest-question-scroll";
import { ChatComposerMeta } from "@/components/chat/chat-composer-meta";
import {
  getChatComposerKeyAction,
  isChatQuestionSendable,
  isChatQuestionTooLong,
} from "@/lib/chat-composer";
import { readStoredChatRateLimit, storeChatRateLimit } from "@/lib/chat-rate-limit-storage";

type FailureKind =
  | "invalid-request"
  | "origin-blocked"
  | "service-unavailable"
  | "rate-limited"
  | "contract"
  | "request";

type FailureState = {
  kind: FailureKind;
  question?: string;
};

type ChatMessage =
  | {
      id: string;
      role: "user";
      content: string;
    }
  | {
      id: string;
      role: "assistant";
      content: string;
      grounded: boolean;
      sources: ResumeRagSource[];
    };

type QuestionTopic = {
  title: string;
  description: string;
  questions: string[];
};

const isQuestionTopic = (value: unknown): value is QuestionTopic => {
  if (!value || typeof value !== "object") return false;

  const topic = value as Partial<QuestionTopic>;

  return (
    typeof topic.title === "string" &&
    typeof topic.description === "string" &&
    Array.isArray(topic.questions) &&
    topic.questions.every((question): question is string => typeof question === "string")
  );
};

const readQuestionTopics = (
  value: unknown,
  fallbackSuggestions: string[],
  fallbackTitle: string,
): QuestionTopic[] => {
  if (Array.isArray(value)) {
    return value.filter(isQuestionTopic);
  }

  if (fallbackSuggestions.length === 0) return [];

  return [
    {
      title: fallbackTitle,
      description: "",
      questions: fallbackSuggestions,
    },
  ];
};

const getFailureState = (caught: unknown, question: string): FailureState => {
  if (caught instanceof ResumeRagContractError) {
    return { kind: "contract", question };
  }

  if (caught instanceof ApiError) {
    if (caught.status === 400) {
      return { kind: "invalid-request", question };
    }

    if (caught.status === 403) {
      return { kind: "origin-blocked", question };
    }

    if (caught.status === 429) {
      return { kind: "rate-limited", question };
    }

    if (caught.status === 503) {
      return { kind: "service-unavailable", question };
    }
  }

  return { kind: "request", question };
};

const toAnalyticsFailureReason = (kind: FailureKind): ResumeRagChatFailureReason => {
  if (kind === "invalid-request") return "invalid_request";
  if (kind === "origin-blocked") return "origin_blocked";
  if (kind === "service-unavailable") return "service_unavailable";
  if (kind === "rate-limited") return "rate_limited";

  return kind;
};

const FailureIcon = ({ kind }: { kind: FailureKind }) => {
  const className = "mt-0.5 size-4 shrink-0";

  if (kind === "origin-blocked") {
    return <ShieldAlert className={className} />;
  }
  if (kind === "service-unavailable") {
    return <DatabaseZap className={className} />;
  }
  if (kind === "rate-limited") {
    return <Clock className={className} />;
  }
  if (kind === "invalid-request") {
    return <TextCursorInput className={className} />;
  }
  if (kind === "contract") {
    return <FileWarning className={className} />;
  }

  return <WifiOff className={className} />;
};

const FailureNotice = ({
  failure,
  onRetry,
}: {
  failure: FailureState;
  onRetry: (question: string) => void;
}) => {
  const t = useTranslations("resumeRag");
  // 형식 오류와 출처 차단은 같은 질문을 다시 보내도 결과가 같아 다시 시도를 띄우지 않는다.
  const canRetry =
    Boolean(failure.question) &&
    failure.kind !== "origin-blocked" &&
    failure.kind !== "invalid-request";

  return (
    <div
      role="alert"
      className="mb-3 overflow-hidden border border-red-900/80 bg-gray-950 text-sm text-red-100"
    >
      <div className="border-b border-red-900/60 bg-red-950/30 px-3 py-1.5 text-xs font-medium text-red-200">
        {t(`failure.${failure.kind}.title`)}
      </div>
      <div className="flex gap-2">
        <div className="flex min-h-20 w-10 items-start justify-center border-r border-red-900/40 pt-3 text-red-300">
          <FailureIcon kind={failure.kind} />
        </div>
        <div className="min-w-0 flex-1 px-3 py-3">
          <div className="text-red-200/80">{t(`failure.${failure.kind}.description`)}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {canRetry ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-red-800 bg-red-950/20 text-red-100 hover:bg-red-900/30 hover:text-red-50"
                onClick={() => onRetry(failure.question as string)}
              >
                <RefreshCw />
                {t("retry")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

const PendingAnswer = () => {
  const t = useTranslations("resumeRag");
  const rawHints = t.raw("pendingHints");
  const hints = Array.isArray(rawHints)
    ? rawHints.filter((hint): hint is string => typeof hint === "string")
    : [];
  const [hintIndex, setHintIndex] = useState(0);

  useEffect(() => {
    if (hints.length <= 1) return;

    const intervalId = window.setInterval(() => {
      setHintIndex(current => (current + 1) % hints.length);
    }, 2800);

    return () => window.clearInterval(intervalId);
  }, [hints.length]);

  return (
    <div className="mr-auto w-full max-w-3xl overflow-hidden border border-gray-700 bg-gray-950/80 text-gray-100">
      <div className="border-b border-gray-800 bg-gray-900 px-3 py-2 text-xs text-gray-400">
        resume.response
      </div>
      <div className="p-3">
        <div className="flex items-start gap-2 text-sm text-gray-300">
          <Loader2 className="mt-0.5 size-4 animate-spin text-blue-300" />
          <div>
            <div className="font-medium">{t("pending.title")}</div>
            <div className="mt-1 text-gray-400">{t("pending.description")}</div>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-3 w-11/12 bg-gray-800" />
          <Skeleton className="h-3 w-9/12 bg-gray-800" />
          <Skeleton className="h-3 w-7/12 bg-gray-800" />
        </div>
        {hints.length > 0 ? (
          <div className="mt-4 border-l border-blue-300/40 bg-blue-300/10 px-3 py-2 text-xs">
            <div className="font-medium text-blue-100/80">{t("pendingHintLabel")}</div>
            <p className="mt-1 min-h-[3.75rem] leading-5 text-gray-300 md:min-h-10">
              {hints[hintIndex]}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
};

const SourceList = ({
  sources,
  resumeKey,
}: {
  sources: readonly ResumeRagSource[];
  resumeKey: string;
}) => {
  const t = useTranslations("resumeRag");
  const groups = groupChatSources(sources);

  if (groups.length === 0) return null;

  return (
    <div className="mt-4 border-t border-gray-800 pt-3">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-gray-400">
        <FileText className="size-3.5 text-blue-300" />
        <span>{t("evidenceLabel")}</span>
        <span className="text-gray-600">/</span>
        <span className="text-gray-300">{t("sources", { count: groups.length })}</span>
      </div>
      <div className="space-y-2 border-l border-gray-700 pl-3">
        {groups.map(({ source, referenceNumbers }) => {
          const label = getChatSourceLabel(source);
          const score = Math.round(source.similarity * 100);
          const link = getChatSourceLink(source, resumeKey);

          return (
            <div key={referenceNumbers[0]} className="min-w-0 text-xs leading-5 text-gray-400">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-gray-300">
                  {referenceNumbers.map(number => `[${number}]`).join(" ")}
                </span>
                {link?.kind === "inferred" ? (
                  <CustomLink
                    href={link.href}
                    title={label}
                    className="min-w-0 break-words text-blue-100 underline-offset-2 hover:underline"
                  >
                    {label}
                  </CustomLink>
                ) : link ? (
                  <a
                    href={link.href}
                    className="min-w-0 break-words text-blue-100 underline-offset-2 hover:underline"
                  >
                    {label}
                  </a>
                ) : (
                  <span className="text-gray-300">{label}</span>
                )}
                <span className="text-gray-400">{t("similarity", { score })}</span>
              </div>
              {source.caveats?.length ? (
                <div className="mt-1 text-gray-400">{source.caveats.join(", ")}</div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const GroundingNotice = ({ grounded }: { grounded: boolean }) => {
  const t = useTranslations("resumeRag");

  if (grounded) return null;

  return (
    <div className="mt-3 border-l border-amber-600 bg-amber-950/20 px-3 py-2 text-xs text-amber-100">
      <div className="flex gap-2">
        <SearchX className="mt-0.5 size-4 shrink-0" />
        <div>
          <div className="font-medium">{t("noEvidence.title")}</div>
          <div className="mt-1 text-amber-100/75">{t("noEvidence.description")}</div>
        </div>
      </div>
    </div>
  );
};

const EmptyChatState = ({
  questionTopics,
  onSelectSuggestion,
}: {
  questionTopics: QuestionTopic[];
  onSelectSuggestion: (suggestion: string) => void;
}) => {
  const t = useTranslations("resumeRag");
  const locale = useLocale();
  const [activeTopicIndex, setActiveTopicIndex] = useState<number | null>(null);
  const activeTopic = activeTopicIndex === null ? null : questionTopics[activeTopicIndex];

  const handleTopicClick = (topicIndex: number) => {
    const willOpen = activeTopicIndex !== topicIndex;
    setActiveTopicIndex(willOpen ? topicIndex : null);

    if (willOpen) {
      trackResumeRagChatTopicExpanded({ locale, topicIndex });
    }
  };

  return (
    <div className="min-h-72 overflow-hidden border border-gray-800 bg-gray-950/70 text-gray-100">
      <div className="flex items-center gap-2 border-b border-gray-800 bg-gray-900 px-3 py-2 text-xs text-gray-400">
        <span className="size-2 rounded-full bg-blue-300" />
        <span>resume-rag.question</span>
      </div>
      <div className="p-4 md:p-6">
        <div className="max-w-2xl">
          <div className="text-base font-semibold text-gray-100">{t("introTitle")}</div>
          <p className="mt-2 text-sm leading-6 text-gray-400">{t("introDescription")}</p>
        </div>

        <div className="mt-5">
          <div className="mb-2 text-xs font-medium uppercase text-gray-400">{t("topicsLabel")}</div>
          <div className="grid gap-2 md:grid-cols-2">
            {questionTopics.map((topic, index) => (
              <Button
                key={topic.title}
                type="button"
                variant="outline"
                aria-expanded={activeTopicIndex === index}
                className={`h-auto min-h-16 w-full justify-start whitespace-normal border-gray-700 px-3 py-3 text-left hover:bg-gray-800 hover:text-gray-50 ${
                  activeTopicIndex === index
                    ? "bg-blue-300/10 text-blue-50"
                    : "bg-gray-900/60 text-gray-200"
                }`}
                onClick={() => handleTopicClick(index)}
              >
                <ChevronRight className="mt-0.5 size-3.5 text-blue-300" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{topic.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-gray-400">
                    {topic.description}
                  </span>
                </span>
              </Button>
            ))}
          </div>
          {activeTopic ? (
            <div className="mt-4 border-l border-blue-300/40 bg-blue-300/10 px-3 py-3">
              <div className="mb-2 text-xs font-medium uppercase text-blue-100/80">
                {t("suggestionsLabel")}
              </div>
              <div className="space-y-2">
                {activeTopic.questions.map(question => (
                  <Button
                    key={question}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto min-h-10 w-full justify-start whitespace-normal border-gray-700 bg-gray-950/80 px-3 py-2 text-left text-gray-200 hover:bg-gray-800 hover:text-gray-50"
                    onClick={() => {
                      trackResumeRagChatSuggestionSelected({
                        locale,
                        topicIndex: activeTopicIndex ?? 0,
                      });
                      onSelectSuggestion(question);
                    }}
                  >
                    <ChevronRight className="mt-0.5 size-3.5 text-blue-300" />
                    <span className="min-w-0">{question}</span>
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

type ResumeQuestionChatProps = {
  initialChatId?: string;
  resumeKey: string;
};

export const ResumeQuestionChat = ({ initialChatId, resumeKey }: ResumeQuestionChatProps) => {
  const t = useTranslations("resumeRag");
  const locale = useLocale();
  const conversation = useResumeConversation("resume", locale, resumeKey);
  const rawSuggestions = t.raw("suggestions");
  const suggestions = Array.isArray(rawSuggestions)
    ? rawSuggestions.filter((suggestion): suggestion is string => typeof suggestion === "string")
    : [];
  const questionTopics = readQuestionTopics(
    t.raw("questionTopics"),
    suggestions,
    t("suggestionsLabel"),
  );
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [rateLimit, setRateLimit] = useState<ResumeRagRateLimit>();
  const hasTrackedComposerFocus = useRef(false);
  const lengthMessageId = useId();
  const isQuestionTooLong = isChatQuestionTooLong(question);
  const { restoredTurns, leftQuestion } = conversation;
  const isAnswering = isSubmitting || leftQuestion?.status === "waiting";
  const latestQuestionRef = useLatestQuestionScroll(isAnswering);
  const latestQuestionId = messages.findLast(({ role }) => role === "user")?.id;

  useEffect(() => {
    setRateLimit(current => current ?? readStoredChatRateLimit("resume"));
  }, []);

  useEffect(() => {
    if (rateLimit) storeChatRateLimit("resume", rateLimit);
  }, [rateLimit]);

  useEffect(() => {
    if (!initialChatId) return;

    const storedChat = readResumeRagChat(initialChatId, resumeKey, locale);
    if (!storedChat) return;
    setMessages([
      {
        id: `${storedChat.id}-user`,
        role: "user",
        content: storedChat.question,
      },
      {
        id: `${storedChat.id}-assistant`,
        role: "assistant",
        content: storedChat.answer,
        grounded: storedChat.grounded,
        sources: storedChat.sources,
      },
    ]);
    setQuestion("");
    setFailure(null);
  }, [initialChatId, resumeKey, locale]);

  useEffect(() => {
    if (restoredTurns === null) return;
    // 답변을 기다리다 떠났던 질문은 방금 보낸 것처럼 이어서 보여준다.
    const unanswered = leftQuestion?.status === "answered" ? null : leftQuestion;
    if (
      restoredTurns.length === 0 &&
      !unanswered &&
      initialChatId &&
      readResumeRagChat(initialChatId, resumeKey, locale)
    )
      return;
    setMessages([
      ...toResumeConversationMessages(restoredTurns),
      ...(unanswered
        ? [{ id: "user-unanswered", role: "user" as const, content: unanswered.question }]
        : []),
    ]);
    if (unanswered?.status === "failed") {
      setFailure({ kind: "request", question: unanswered.question });
      setQuestion(current => current || unanswered.question);
    } else setFailure(null);
  }, [restoredTurns, leftQuestion, initialChatId, resumeKey, locale]);

  const canSubmit = useMemo(
    () =>
      isChatQuestionSendable(question) &&
      !isAnswering &&
      !conversation.isRestoring &&
      !conversation.restoreError,
    [isAnswering, question, conversation.isRestoring, conversation.restoreError],
  );

  const handleComposerFocus = () => {
    if (hasTrackedComposerFocus.current) return;

    hasTrackedComposerFocus.current = true;
    trackResumeRagChatComposerFocused({
      entryPoint: "resume_question",
      locale,
    });
  };

  const submitQuestion = async (rawQuestion: string, options: { appendUserMessage: boolean }) => {
    const trimmedQuestion = rawQuestion.trim();
    if (
      !isChatQuestionSendable(trimmedQuestion) ||
      isSubmitting ||
      conversation.isWorking ||
      conversation.isRestoring ||
      conversation.restoreError
    )
      return;

    setIsSubmitting(true);
    setFailure(null);
    if (options.appendUserMessage) {
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmedQuestion,
      };
      setMessages(prev => [...prev, userMessage]);
    }
    setQuestion("");
    trackResumeRagChatSubmitted({
      entryPoint: "resume_question",
      locale,
      question: trimmedQuestion,
    });

    try {
      preloadChatAnswer();
      const response = await conversation.send(trimmedQuestion, askResumeRag);
      setRateLimit(response.rateLimit);
      setMessages(prev => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: response.answer,
          grounded: response.grounded,
          sources: response.sources,
        },
      ]);
      trackResumeRagChatCompleted({
        entryPoint: "resume_question",
        locale,
        question: trimmedQuestion,
        grounded: response.grounded,
        sourceCount: response.sources.length,
      });
    } catch (caught) {
      const nextRateLimit = readResumeRagRateLimitFromError(caught);
      if (nextRateLimit) setRateLimit(nextRateLimit);

      const failureState = getFailureState(caught, trimmedQuestion);
      trackResumeRagChatFailed({
        entryPoint: "resume_question",
        locale,
        question: trimmedQuestion,
        failureReason: toAnalyticsFailureReason(failureState.kind),
      });
      setFailure(failureState);
      // 보내지 못한 질문을 고쳐 다시 보낼 수 있게 입력창에 되돌린다.
      setQuestion(current => current || trimmedQuestion);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitQuestion(question, { appendUserMessage: true });
  };

  return (
    <section
      className="flex min-h-0 flex-1 flex-col md:min-h-[calc(100svh-15rem)]"
      data-testid="resume-rag-chat-shell"
    >
      <ResumeConversationToolbar
        isRestoring={conversation.isRestoring}
        isWorking={conversation.isWorking}
        hasError={Boolean(conversation.restoreError)}
        memoryOnly={conversation.memoryOnly}
        onRestore={conversation.restore}
        onReset={async () => {
          if (await conversation.reset()) {
            if (initialChatId) {
              try {
                window.sessionStorage.removeItem(
                  createResumeRagChatStorageKey(initialChatId, resumeKey, locale),
                );
              } catch {
                /* 저장소 차단 시 메모리만 초기화한다. */
              }
            }
            setMessages([]);
            setQuestion("");
            setFailure(null);
          }
        }}
      />
      <div
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pb-4"
        data-testid="resume-rag-chat-scroll-region"
      >
        {messages.length === 0 ? (
          <EmptyChatState questionTopics={questionTopics} onSelectSuggestion={setQuestion} />
        ) : (
          messages.map(message => (
            <div
              key={message.id}
              ref={message.id === latestQuestionId ? latestQuestionRef : undefined}
              className={
                message.role === "user" ? "flex scroll-mt-4 justify-end" : "flex justify-start"
              }
            >
              {message.role === "user" ? (
                <div className="max-w-[min(34rem,86%)] rounded-lg rounded-br-sm border border-blue-300/25 bg-blue-300/15 px-3.5 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap text-blue-50 shadow-sm shadow-black/20">
                  {message.content}
                </div>
              ) : (
                <div className="w-full max-w-3xl overflow-hidden border border-gray-700 bg-gray-950/80 text-gray-100">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 bg-gray-900 px-3 py-2 text-xs text-gray-400">
                    <span>resume.response</span>
                    <span
                      className={
                        message.grounded
                          ? "border border-blue-300/30 bg-blue-300/10 px-2 py-0.5 text-blue-100"
                          : "border border-amber-600/40 bg-amber-950/30 px-2 py-0.5 text-amber-100"
                      }
                    >
                      {message.grounded ? t("groundedBadge") : t("noEvidence.title")}
                    </span>
                  </div>
                  <div className="space-y-3 px-3 py-3 text-sm leading-6 break-words">
                    <ChatAnswer content={message.content} />
                  </div>
                  <div className="px-3 pb-3">
                    <GroundingNotice grounded={message.grounded} />
                    <SourceList sources={message.sources} resumeKey={resumeKey} />
                  </div>
                </div>
              )}
            </div>
          ))
        )}
        {isAnswering ? <PendingAnswer /> : null}
        {failure ? (
          <FailureNotice
            failure={failure}
            onRetry={retryQuestion => {
              void submitQuestion(retryQuestion, { appendUserMessage: false });
            }}
          />
        ) : null}
      </div>

      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-gray-800 bg-gray-950/85 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:pb-3"
        data-testid="resume-rag-question-composer"
      >
        <div className="flex items-end gap-2 rounded-lg border border-gray-700 bg-gray-900/80 p-2 transition-colors focus-within:border-blue-300/70">
          <Textarea
            value={question}
            onFocus={handleComposerFocus}
            onChange={event => setQuestion(event.target.value)}
            placeholder={t("placeholder")}
            aria-label={t("composerLabel")}
            aria-invalid={isQuestionTooLong || undefined}
            aria-describedby={lengthMessageId}
            onKeyDown={event => {
              const action = getChatComposerKeyAction({
                key: event.key,
                shiftKey: event.shiftKey,
                isComposing: event.nativeEvent.isComposing,
                keyCode: event.nativeEvent.keyCode,
              });
              if (!action) return;

              event.preventDefault();
              if (action === "submit" && canSubmit) {
                void submitQuestion(question, { appendUserMessage: true });
              }
            }}
            rows={1}
            className="max-h-36 min-h-11 flex-1 resize-none field-sizing-content border-0 bg-transparent px-2 py-2 text-sm text-gray-100 shadow-none placeholder:text-gray-400 focus-visible:border-transparent focus-visible:ring-0 md:min-h-11"
            disabled={isAnswering || conversation.isRestoring}
          />
          <Button
            type="submit"
            size="icon"
            disabled={!canSubmit}
            aria-label={isAnswering ? t("submitting") : t("submit")}
            className="size-10 shrink-0 rounded-md bg-blue-300 text-white hover:bg-blue-200"
          >
            {isAnswering ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </div>
        <ChatComposerMeta
          question={question}
          lengthMessageId={lengthMessageId}
          className="px-1 pt-2"
        />
        <ResumeRagRateLimitStatus
          rateLimit={rateLimit}
          className="px-1 pt-1 text-xs text-gray-400"
        />
      </form>
    </section>
  );
};
