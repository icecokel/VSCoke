import {
  resumeConversationStorageKey,
  type ResumeConversationChannel,
} from "./resume-conversation-client";

export type PendingResumeQuestion = {
  conversationId: string;
  requestId: string;
  question: string;
  /** 이 시각까지는 서버가 답변을 만들고 있을 수 있다. */
  waitUntil: number;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// 질문 원문이 남으므로 탭을 닫으면 지워지는 sessionStorage에 둔다.
const getSessionStorage = (): StorageLike | undefined => {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
};

const createStorageKey = (channel: ResumeConversationChannel, locale: string, resumeKey: string) =>
  `${resumeConversationStorageKey(channel, locale, resumeKey)}.pending`;

const isPendingResumeQuestion = (value: unknown): value is PendingResumeQuestion => {
  if (!value || typeof value !== "object") return false;
  const pending = value as Partial<PendingResumeQuestion>;
  return (
    typeof pending.conversationId === "string" &&
    typeof pending.requestId === "string" &&
    typeof pending.question === "string" &&
    typeof pending.waitUntil === "number"
  );
};

export const readPendingResumeQuestion = (
  channel: ResumeConversationChannel,
  locale: string,
  resumeKey = "pe",
  storage = getSessionStorage(),
): PendingResumeQuestion | null => {
  try {
    const value: unknown = JSON.parse(
      storage?.getItem(createStorageKey(channel, locale, resumeKey)) ?? "null",
    );
    return isPendingResumeQuestion(value) ? value : null;
  } catch {
    return null;
  }
};

export const storePendingResumeQuestion = (
  channel: ResumeConversationChannel,
  locale: string,
  pending: PendingResumeQuestion | null,
  resumeKey = "pe",
  storage = getSessionStorage(),
): void => {
  try {
    const key = createStorageKey(channel, locale, resumeKey);
    if (pending) storage?.setItem(key, JSON.stringify(pending));
    else storage?.removeItem(key);
  } catch {
    /* 저장소가 막혀 있으면 화면을 벗어난 질문은 이어받지 않는다. */
  }
};
