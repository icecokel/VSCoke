import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
const originalFetch = globalThis.fetch;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
const visitorId = "b5fa93a9-5f91-44f0-9f6e-02e4360a1594";
const sessionId = "c5fa93a9-5f91-44f0-9f6e-02e4360a1594";
const nextSessionId = "d5fa93a9-5f91-44f0-9f6e-02e4360a1594";
const requests: Array<{ url: string; init?: RequestInit }> = [];
let responseStatuses: number[];
let sessionStore: Map<string, string>;

type SentBatch = {
  visitorId: string;
  sessionId: string;
  events: Array<{
    eventId: string;
    sequence: number;
    eventType: string;
    path: string;
    target?: string;
    ageMs: number;
    deviceType?: string;
    referrerHost?: string;
  }>;
};

const sent = (index: number) => JSON.parse(String(requests[index].init?.body)) as SentBatch;
// 타이머가 시작한 전송이 응답을 처리할 때까지 기다린다.
const settle = () => new Promise(resolve => setImmediate(resolve));
const click = (target: string) => ({ eventType: "click" as const, path: "/ko-KR", target });

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_800_000_000_000 });
  requests.length = 0;
  responseStatuses = [];
  sessionStore = new Map();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      innerWidth: 390,
      location: { origin: "https://vscoke.example", pathname: "/ko-KR" },
      sessionStorage: {
        getItem: (key: string) => sessionStore.get(key) ?? null,
        setItem: (key: string, value: string) => sessionStore.set(key, value),
      },
    },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { referrer: "https://www.google.com/search?q=private" },
  });
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    return new Response(null, { status: responseStatuses.shift() ?? 202 });
  };
});

afterEach(() => {
  mock.timers.reset();
  globalThis.fetch = originalFetch;
  for (const [name, descriptor] of [
    ["window", originalWindow],
    ["document", originalDocument],
  ] as const) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

test("세션의 첫 이벤트 앞에 유입 정보를 남기고 순서를 이어 매긴다", async () => {
  const { createUserFlowLog } = await import("./user-flow-log");
  const log = createUserFlowLog();
  log.record({ visitorId, sessionId }, { eventType: "page_view", path: "/ko-KR" });
  log.record({ visitorId, sessionId }, click("button:start"));
  await log.flush();

  assert.equal(requests[0].url, "https://api.example.com/usage/flow-events");
  assert.equal(requests[0].init?.credentials, "omit");
  assert.deepEqual(
    sent(0).events.map(event => [event.sequence, event.eventType]),
    [
      [0, "session_start"],
      [1, "page_view"],
      [2, "click"],
    ],
  );
  assert.equal(sent(0).events[0].deviceType, "mobile");
  assert.equal(sent(0).events[0].referrerHost, "www.google.com");
  assert.equal(JSON.stringify(sent(0)).includes("private"), false);

  // 문서를 새로 읽어도 같은 탭의 세션은 저장된 순서를 잇는다.
  const reloaded = createUserFlowLog();
  reloaded.record({ visitorId, sessionId }, click("button:again"));
  await reloaded.flush();
  assert.deepEqual(
    sent(1).events.map(event => event.sequence),
    [3],
  );

  // 같은 탭에서 세션만 바뀌면 순서를 새로 시작하고 이전 유입 경로는 붙이지 않는다.
  reloaded.record({ visitorId, sessionId: nextSessionId }, click("button:later"));
  await reloaded.flush();
  assert.deepEqual(
    sent(2).events.map(event => [event.sequence, event.eventType, event.referrerHost]),
    [
      [0, "session_start", undefined],
      [1, "click", undefined],
    ],
  );
});

test("10초 동안 모아 한 번에 보내고 발생 뒤 지난 시간을 함께 보낸다", async () => {
  const { createUserFlowLog } = await import("./user-flow-log");
  const log = createUserFlowLog();
  log.record({ visitorId, sessionId }, click("button:first"));
  mock.timers.tick(4000);
  log.record({ visitorId, sessionId }, click("button:second"));
  mock.timers.tick(5999);
  await settle();
  assert.equal(requests.length, 0);

  mock.timers.tick(1);
  await settle();
  assert.equal(requests.length, 1);
  assert.deepEqual(
    sent(0).events.map(event => event.ageMs),
    [10_000, 10_000, 6000],
  );
});

test("20개가 모이면 기다리지 않고 보내며 한 요청은 세션별 50개까지 담는다", async () => {
  const { createUserFlowLog } = await import("./user-flow-log");
  const log = createUserFlowLog();
  for (let index = 0; index < 18; index += 1) {
    log.record({ visitorId, sessionId }, click(`button:${index}`));
  }
  mock.timers.tick(0);
  await settle();
  assert.equal(requests.length, 0);

  log.record({ visitorId, sessionId }, click("button:threshold"));
  mock.timers.tick(0);
  await settle();
  assert.equal(sent(0).events.length, 20);

  for (let index = 0; index < 60; index += 1) {
    log.record({ visitorId, sessionId }, click(`button:more-${index}`));
  }
  log.record({ visitorId, sessionId: nextSessionId }, click("button:other-session"));
  await log.flush();
  assert.equal(sent(1).events.length, 50);
  assert.equal(sent(1).sessionId, sessionId);
  await log.flush();
  await log.flush();
  assert.deepEqual(
    [sent(2).sessionId, sent(2).events.length, sent(3).sessionId, sent(3).events.length],
    [sessionId, 10, nextSessionId, 2],
  );
});

test("요청을 겹치지 않고 429·5xx·네트워크 실패는 1분 뒤 같은 ID로 다시 보낸다", async () => {
  const { createUserFlowLog } = await import("./user-flow-log");
  const log = createUserFlowLog();
  let release = () => {};
  globalThis.fetch = (input, init) => {
    requests.push({ url: String(input), init });
    return new Promise<Response>(resolve => {
      release = () => resolve(new Response(null, { status: 429 }));
    });
  };
  log.record({ visitorId, sessionId }, click("button:first"));
  const pending = log.flush();
  log.record({ visitorId, sessionId }, click("button:second"));
  await log.flush();
  assert.equal(requests.length, 1);
  release();
  await pending;

  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    if (requests.length === 2) throw new Error("connection lost");
    return new Response(null, { status: requests.length === 3 ? 503 : 202 });
  };
  // 대기 중에는 화면 숨김처럼 직접 요청한 전송도 나가지 않는다.
  await log.flush();
  mock.timers.tick(59_999);
  await settle();
  assert.equal(requests.length, 1);

  for (const expectedRequests of [2, 3, 4]) {
    mock.timers.tick(60_000);
    await settle();
    assert.equal(requests.length, expectedRequests);
  }
  assert.deepEqual(
    sent(3)
      .events.slice(0, 2)
      .map(event => event.eventId),
    sent(0).events.map(event => event.eventId),
  );
  assert.equal(sent(3).events.length, 3);

  mock.timers.tick(120_000);
  await settle();
  assert.equal(requests.length, 4);
});

test("형식 오류로 거절된 묶음과 1시간이 지난 이벤트는 다시 보내지 않는다", async () => {
  const { createUserFlowLog } = await import("./user-flow-log");
  const log = createUserFlowLog();
  responseStatuses = [400];
  log.record({ visitorId, sessionId }, click("button:rejected"));
  await log.flush();
  await log.flush();
  mock.timers.tick(120_000);
  await settle();
  assert.equal(requests.length, 1);

  responseStatuses = [500];
  log.record({ visitorId, sessionId }, click("button:stale"));
  await log.flush();
  mock.timers.tick(3_600_001);
  await settle();
  assert.equal(requests.length, 2);
});

test("서버가 같은 묶음에 세 번 오류를 내면 버리고 뒤의 이벤트를 이어 보낸다", async () => {
  const { createUserFlowLog } = await import("./user-flow-log");
  const log = createUserFlowLog();
  responseStatuses = [500, 500, 500];
  log.record({ visitorId, sessionId }, click("button:poison"));
  await log.flush();
  for (const expectedRequests of [2, 3]) {
    mock.timers.tick(60_000);
    await settle();
    assert.equal(requests.length, expectedRequests);
  }

  // 버린 뒤에도 서버가 회복할 시간을 준 다음에 새 이벤트를 보낸다.
  log.record({ visitorId, sessionId }, click("button:next"));
  await log.flush();
  assert.equal(requests.length, 3);
  mock.timers.tick(60_000);
  await settle();
  assert.equal(requests.length, 4);
  assert.deepEqual(
    sent(3).events.map(event => event.target),
    ["button:next"],
  );
});

test("저장소가 막혀도 현재 문서에서는 순서를 잇고 기록을 계속한다", async () => {
  const { createUserFlowLog } = await import("./user-flow-log");
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    },
  });
  const log = createUserFlowLog();
  log.record({ visitorId, sessionId }, click("button:first"));
  log.record({ visitorId, sessionId }, click("button:second"));
  await log.flush();
  assert.deepEqual(
    sent(0).events.map(event => event.sequence),
    [0, 1, 2],
  );
});
