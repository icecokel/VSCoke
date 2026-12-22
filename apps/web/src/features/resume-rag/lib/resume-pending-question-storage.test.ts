import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readPendingResumeQuestion,
  storePendingResumeQuestion,
} from "./resume-pending-question-storage";

const createMemoryStorage = () => {
  const values = new Map<string, string>();

  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
};

const pending = {
  conversationId: "conversation-1",
  requestId: "request-1",
  question: "이 프로젝트에서 맡은 역할은?",
  waitUntil: 1_700_000_000_000,
};

test("기다리던 질문은 채널·언어·문서별로 따로 읽는다", () => {
  const storage = createMemoryStorage();

  storePendingResumeQuestion("resume", "ko-KR", pending, "fe", storage);

  assert.deepEqual(readPendingResumeQuestion("resume", "ko-KR", "fe", storage), pending);
  assert.equal(readPendingResumeQuestion("resume", "ko-KR", "pe", storage), null);
  assert.equal(readPendingResumeQuestion("resume", "en-US", "fe", storage), null);
  assert.equal(readPendingResumeQuestion("main", "ko-KR", "fe", storage), null);
});

test("질문이 끝나면 기록을 지운다", () => {
  const storage = createMemoryStorage();

  storePendingResumeQuestion("main", "ko-KR", pending, "pe", storage);
  storePendingResumeQuestion("main", "ko-KR", null, "pe", storage);

  assert.equal(storage.values.size, 0);
});

test("깨진 기록과 막힌 저장소는 기다리는 질문이 없는 것으로 본다", () => {
  const storage = createMemoryStorage();
  storePendingResumeQuestion("main", "ko-KR", pending, "pe", storage);
  const [key] = storage.values.keys();

  storage.values.set(key, "{");
  assert.equal(readPendingResumeQuestion("main", "ko-KR", "pe", storage), null);
  storage.values.set(key, JSON.stringify({ ...pending, waitUntil: "soon" }));
  assert.equal(readPendingResumeQuestion("main", "ko-KR", "pe", storage), null);

  const blocked = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
  assert.doesNotThrow(() => storePendingResumeQuestion("main", "ko-KR", pending, "pe", blocked));
  assert.equal(readPendingResumeQuestion("main", "ko-KR", "pe", blocked), null);
});
