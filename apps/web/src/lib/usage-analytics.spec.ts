import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
const originalFetch = globalThis.fetch;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalNow = Date.now;
const requests: Array<{ url: string; init?: RequestInit }> = [];
let localStore: Map<string, string>;
let sessionStore: Map<string, string>;

const storage = (store: Map<string, string>) => ({
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
});

beforeEach(() => {
  // 집계 이벤트는 흐름 로그에도 쌓인다. 묶음 전송 타이머를 멈춰 두어야 요청 수 검증이
  // 흐름 전송과 섞이지 않는다.
  mock.timers.enable({ apis: ["setTimeout"] });
  requests.length = 0;
  localStore = new Map();
  sessionStore = new Map();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { pathname: "/ko-KR" },
      localStorage: storage(localStore),
      sessionStorage: storage(sessionStore),
    },
  });
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    return new Response(null, { status: 202 });
  };
});

afterEach(() => {
  mock.timers.reset();
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

const payload = (index: number) =>
  JSON.parse(String(requests[index].init?.body)) as {
    eventId: string;
    visitorId: string;
    sessionId: string;
    path: string;
    durationMs?: number;
  };

test("전송 전에 쿼리·해시·동적 식별자를 제거하고 알려진 화면만 수집한다", async () => {
  const { getUsagePath, trackUsageEvent } = await import("./usage-analytics");
  assert.equal(getUsagePath("/ko-KR/share/private-id?token=secret#name"), "/ko-KR/share/:id");
  assert.equal(getUsagePath("/en-US/blog/dev/article"), "/en-US/blog/:slug");
  assert.equal(getUsagePath("/ja-JP/resume/company"), "/ja-JP/resume/:slug");
  assert.equal(getUsagePath("/ko-KR/hobby/espresso/123"), "/ko-KR/hobby/espresso/:id");
  assert.equal(getUsagePath("/ko-KR/blog/dashboard"), "/ko-KR/blog/dashboard");
  assert.equal(getUsagePath("/ko-KR/game/arcade-basketball"), "/ko-KR/game/arcade-basketball");
  // 로그인 안내 화면은 API가 받는 경로 목록에 없으므로 집계하지 않는다.
  assert.equal(getUsagePath("/ko-KR/auth/error"), undefined);
  await trackUsageEvent("page_view", undefined, { path: "/unknown/person@example.com" });
  assert.equal(requests.length, 0);
  await trackUsageEvent("page_view", undefined, { path: "/ko-KR/share/private-id?token=secret" });
  assert.equal(payload(0).path, "/ko-KR/share/:id");
  assert.equal(String(requests[0].init?.body).includes("secret"), false);
  assert.equal(requests[0].init?.credentials, "omit");
});

test("방문자는 유지하고 30분 비활동 경계에서 세션을 교체한다", async () => {
  const { trackUsageEvent } = await import("./usage-analytics");
  let now = 1_800_000_000_000;
  Date.now = () => now;
  await trackUsageEvent("page_view");
  now += 29 * 60 * 1000;
  await trackUsageEvent("chat_submitted", "main_chat");
  now += 30 * 60 * 1000;
  await trackUsageEvent("chat_completed", "main_chat", { durationMs: 40.6 });
  assert.equal(payload(0).visitorId, payload(2).visitorId);
  assert.equal(payload(0).sessionId, payload(1).sessionId);
  assert.notEqual(payload(1).sessionId, payload(2).sessionId);
  assert.notEqual(payload(0).eventId, payload(1).eventId);
  assert.equal(payload(2).durationMs, 41);
});

test("응답 유실은 같은 이벤트 ID로 한 번 재시도하고 4xx는 재시도하지 않는다", async () => {
  const { trackUsageEvent } = await import("./usage-analytics");
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    if (requests.length === 1) throw new Error("connection lost");
    return new Response(null, { status: 202 });
  };
  await trackUsageEvent("page_view");
  assert.equal(requests.length, 2);
  assert.equal(payload(0).eventId, payload(1).eventId);
  requests.length = 0;
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    return new Response(null, { status: 429 });
  };
  await trackUsageEvent("page_view");
  assert.equal(requests.length, 1);
});

test("저장소 차단과 API 장애가 기능 실행으로 전파되지 않는다", async () => {
  const { trackUsageEvent } = await import("./usage-analytics");
  const blockedStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  window.localStorage = blockedStorage as unknown as Storage;
  window.sessionStorage = blockedStorage as unknown as Storage;
  await trackUsageEvent("game_started", "sky_drop");
  await trackUsageEvent("game_completed", "sky_drop");
  assert.equal(payload(0).visitorId, payload(1).visitorId);
  assert.equal(payload(0).sessionId, payload(1).sessionId);
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  await assert.doesNotReject(trackUsageEvent("page_view"));
});

test("세션 저장소 쓰기만 실패해도 메모리의 최근 활동 시각과 세션을 유지한다", async () => {
  const { trackUsageEvent } = await import("./usage-analytics");
  let now = 1_900_000_000_000;
  Date.now = () => now;
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota exceeded");
      },
    },
  });
  await trackUsageEvent("page_view");
  await trackUsageEvent("chat_submitted", "main_chat");
  assert.equal(payload(0).sessionId, payload(1).sessionId);

  const stale = JSON.stringify({ id: payload(0).sessionId, lastSeenAt: now });
  Object.defineProperty(window.sessionStorage, "getItem", { value: () => stale });
  now += 30 * 60 * 1000;
  await trackUsageEvent("page_view");
  assert.notEqual(payload(1).sessionId, payload(2).sessionId);
  now += 1000;
  await trackUsageEvent("page_view");
  assert.equal(payload(2).sessionId, payload(3).sessionId);
});

test("집계 이벤트와 클릭·화면 이탈을 한 세션의 흐름으로 묶어 보낸다", async () => {
  const { trackUsageEvent, trackUserFlowEvent } = await import("./usage-analytics");
  const { userFlowLog } = await import("./user-flow-log");
  const flowBatches = () =>
    requests
      .filter(request => request.url.endsWith("/usage/flow-events"))
      .map(
        request =>
          JSON.parse(String(request.init?.body)) as {
            sessionId: string;
            events: Array<{
              sequence: number;
              eventType: string;
              path: string;
              target?: string;
              label?: string;
              durationMs?: number;
              scrollDepth?: number;
            }>;
          },
      );
  const drain = async () => {
    for (let sentCount = -1; sentCount !== requests.length; ) {
      sentCount = requests.length;
      await userFlowLog.flush();
    }
  };
  // 앞선 테스트가 쌓아 둔 흐름 이벤트를 비우고 시작한다.
  await drain();
  requests.length = 0;

  let now = 2_000_000_000_000;
  Date.now = () => now;
  await trackUsageEvent("page_view", undefined, { path: "/ko-KR/blog/dev/article?ref=private" });
  trackUserFlowEvent("click", { target: "link:/ko-KR/game", label: "게임 센터" });
  await drain();
  // 오래 읽다가 떠난 기록은 새 세션이 아니라 보고 있던 세션에 남는다.
  now += 40 * 60 * 1000;
  trackUserFlowEvent("page_leave", {
    path: "/ko-KR/blog/dev/article",
    durationMs: 2_400_000,
    scrollDepth: 80,
  });
  await trackUsageEvent("game_started", "sky_drop", { path: "/ko-KR/game/sky-drop" });
  trackUserFlowEvent("click", { path: "/unknown/person@example.com", target: "button:secret" });
  now += 30 * 60 * 1000;
  trackUserFlowEvent("click", { path: "/ko-KR/game/sky-drop", target: "button:retry" });
  await drain();

  const events = flowBatches().flatMap(batch =>
    batch.events.map(event => ({ ...event, sessionId: batch.sessionId })),
  );
  const firstSessionId = payload(0).sessionId;
  assert.deepEqual(
    events.map(event => [event.sessionId === firstSessionId, event.sequence, event.eventType]),
    [
      [true, 0, "session_start"],
      [true, 1, "page_view"],
      [true, 2, "click"],
      [true, 3, "page_leave"],
      [true, 4, "game_started"],
      [false, 0, "session_start"],
      [false, 1, "click"],
    ],
  );
  assert.deepEqual(
    events.map(event => event.path),
    [
      "/ko-KR/blog/:slug",
      "/ko-KR/blog/:slug",
      "/ko-KR",
      "/ko-KR/blog/:slug",
      "/ko-KR/game/sky-drop",
      "/ko-KR/game/sky-drop",
      "/ko-KR/game/sky-drop",
    ],
  );
  assert.deepEqual(
    [events[2].target, events[2].label, events[3].durationMs, events[3].scrollDepth],
    ["link:/ko-KR/game", "게임 센터", 2_400_000, 80],
  );
  assert.equal(events[4].target, "sky_drop");
  assert.equal(JSON.stringify(flowBatches()).includes("private"), false);
});
