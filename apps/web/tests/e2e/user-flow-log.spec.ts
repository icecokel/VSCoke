import { expect, test, type Page } from "@playwright/test";
import ko from "../../messages/ko-KR.json";
import { expectPath, gotoWithRetry, loadMessages } from "./test-helpers";

type FlowEvent = {
  eventId: string;
  sequence: number;
  eventType: string;
  path: string;
  target?: string;
  label?: string;
  durationMs?: number;
  scrollDepth?: number;
  deviceType?: string;
  ageMs: number;
};
type FlowBatch = { visitorId: string; sessionId: string; events: FlowEvent[] };

const collectFlowBatches = async (page: Page) => {
  const batches: FlowBatch[] = [];
  await page.route("**/usage/events", route => route.fulfill({ status: 202, body: "{}" }));
  await page.route("**/usage/flow-events", async route => {
    batches.push(route.request().postDataJSON() as FlowBatch);
    await route.fulfill({ status: 202, contentType: "application/json", body: "{}" });
  });
  return batches;
};

// 탭을 떠나는 순간을 재현한다. 모아 둔 이벤트는 이때 바로 전송된다.
const hidePage = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });

const eventsOf = (batches: FlowBatch[]) =>
  batches.flatMap(batch => batch.events).sort((left, right) => left.sequence - right.sequence);

test("화면 이동·클릭·기능 사용·체류 시간을 한 세션의 순서로 남긴다", async ({ page }) => {
  const batches = await collectFlowBatches(page);
  const usageSessions: string[] = [];
  page.on("request", request => {
    if (request.url().endsWith("/usage/events")) {
      usageSessions.push((request.postDataJSON() as { sessionId: string }).sessionId);
    }
  });
  const messages = loadMessages("ko-KR");

  await gotoWithRetry(page, "/ko-KR?token=must-not-collect");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: messages.home.cards.gameTitle })
    .click();
  await expectPath(page, /\/ko-KR\/game$/);
  await page.getByRole("button", { name: /Sky Drop/ }).click();
  await expectPath(page, /\/ko-KR\/game\/sky-drop$/);
  await page.getByRole("button", { name: messages.Game.start, exact: true }).click();
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
  // 게임 판 조작은 흐름에 남기지 않는다.
  await page.getByTestId("sky-drop-column-0").click();
  await page.getByTestId("sky-drop-column-1").click();
  await hidePage(page);

  await expect
    .poll(() => eventsOf(batches).some(event => event.eventType === "page_hidden"))
    .toBe(true);
  const recorded = eventsOf(batches);
  expect(recorded.map(event => event.sequence)).toEqual(recorded.map((_, index) => index));
  // 테스트 환경에 없는 API의 실패 표시는 이 흐름의 검증 대상이 아니다.
  const events = recorded.filter(event => event.eventType !== "error");
  expect(events.map(event => [event.eventType, event.path, event.target ?? null])).toEqual([
    ["session_start", "/ko-KR", null],
    ["page_view", "/ko-KR", null],
    ["click", "/ko-KR", "button:@nav"],
    ["page_leave", "/ko-KR", null],
    ["page_view", "/ko-KR/game", null],
    ["click", "/ko-KR/game", "button:@main"],
    ["page_leave", "/ko-KR/game", null],
    ["page_view", "/ko-KR/game/sky-drop", null],
    ["click", "/ko-KR/game/sky-drop", "button:game-start-button"],
    ["game_started", "/ko-KR/game/sky-drop", "sky_drop"],
    ["page_hidden", "/ko-KR/game/sky-drop", null],
  ]);
  expect(events[0].deviceType).toBe("desktop");
  expect(events[2].label).toBe(messages.home.cards.gameTitle);
  expect(events[5].label).toBe("Sky Drop");
  for (const exit of events.filter(event => event.eventType.startsWith("page_"))) {
    if (exit.eventType === "page_view") continue;
    expect(exit.durationMs).toBeGreaterThanOrEqual(0);
    expect(exit.durationMs).toBeLessThan(60_000);
  }

  // 한 방문은 집계 이벤트와 같은 익명 세션 하나로 묶인다.
  expect(new Set(batches.map(batch => batch.sessionId)).size).toBe(1);
  expect(usageSessions.every(sessionId => sessionId === batches[0].sessionId)).toBe(true);
  expect(JSON.stringify(batches)).not.toContain("must-not-collect");
});

test("입력·비공개 문구·오류 내용은 남기지 않고 읽은 깊이와 오류 지점을 남긴다", async ({
  page,
}) => {
  const batches = await collectFlowBatches(page);
  await page.route("**/main-chat", route => route.abort("failed"));
  await page.route("**/resume-rag/conversations**", route => route.abort("failed"));
  await page.route("**/client-errors", route => route.fulfill({ status: 202, body: "{}" }));

  await gotoWithRetry(page, "/ko-KR");
  const question = page.getByRole("textbox", { name: ko.home.mainChat.placeholder });
  await question.click();
  await question.fill("flow-private-question");
  // 사용자가 만든 글자가 들어가는 영역은 누른 위치만 남기고 문구는 남기지 않는다.
  const navigation = page.getByRole("navigation");
  await navigation.evaluate(element => element.setAttribute("data-flow-private", ""));
  await navigation.getByRole("button", { name: ko.home.cards.gameTitle }).click();
  await expectPath(page, /\/ko-KR\/game$/);
  // 문서를 새로 읽기 전에 모아 둔 이벤트를 보내게 한다.
  await hidePage(page);
  await expect.poll(() => eventsOf(batches).some(event => event.eventType === "click")).toBe(true);

  await gotoWithRetry(page, "/ko-KR/blog/journal/user-flow-logging-429-investigation");
  await page.locator("main").first().hover();
  await page.mouse.wheel(0, 100_000);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const scroller = [document.scrollingElement, ...document.querySelectorAll("*")].find(
          element => element && element.scrollTop > 0 && element.clientHeight > 300,
        );
        return scroller
          ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
          : false;
      }),
    )
    .toBe(true);
  await page.evaluate(
    () =>
      new Promise<void>(resolve => {
        setTimeout(() => {
          setTimeout(resolve);
          throw new Error("flow-error-detail");
        });
      }),
  );
  await hidePage(page);

  const blogExit = () =>
    eventsOf(batches).find(
      event => event.eventType === "page_hidden" && event.path === "/ko-KR/blog/:slug",
    );
  await expect.poll(() => blogExit()?.scrollDepth).toBeGreaterThanOrEqual(95);
  const events = eventsOf(batches);
  expect(events.filter(event => event.eventType === "click")).toMatchObject([
    { path: "/ko-KR", target: "button:@nav" },
  ]);
  expect(events.find(event => event.eventType === "click")?.label).toBeUndefined();
  expect(events.filter(event => event.target === "runtime")).toMatchObject([
    { eventType: "error", path: "/ko-KR/blog/:slug" },
  ]);
  expect(JSON.stringify(batches)).not.toContain("flow-error-detail");
  expect(JSON.stringify(batches)).not.toContain(ko.home.cards.gameTitle);
  expect(JSON.stringify(batches)).not.toContain("flow-private-question");
  expect(JSON.stringify(batches)).not.toContain("user-flow-logging-429-investigation");
});

test("흐름 수집 API가 실패해도 화면 이동과 기능을 그대로 쓸 수 있다", async ({ page }) => {
  await page.route("**/usage/**", route => route.abort("failed"));
  await gotoWithRetry(page, "/ko-KR/game/sky-drop");
  await hidePage(page);
  await page.getByRole("button", { name: loadMessages("ko-KR").Game.start, exact: true }).click();
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
});
