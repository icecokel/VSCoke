import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Route } from "@playwright/test";
import en from "../../messages/en-US.json";
import ja from "../../messages/ja-JP.json";
import ko from "../../messages/ko-KR.json";
import { gotoWithRetry, mockResumeConversationStorage } from "./test-helpers";

const channels = {
  main: {
    path: "/ko-KR",
    route: "**/main-chat",
    textbox: ko.home.mainChat.placeholder,
    pending: ko.home.mainChat.pending,
  },
  resume: {
    path: "/ko-KR/resume/question",
    route: "**/resume-rag/chat",
    textbox: ko.resumeRag.composerLabel,
    pending: ko.resumeRag.pending.title,
  },
} as const;

const createTurn = (question: string, answer: string) => ({
  id: randomUUID(),
  requestId: randomUUID(),
  question,
  answer,
  grounded: true,
  sources: [],
  createdAt: new Date().toISOString(),
});

const openLongConversation = async (page: Page, channel: keyof typeof channels) => {
  const storage = await mockResumeConversationStorage(page);
  const access = {
    id: randomUUID(),
    token: "a".repeat(64),
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  };
  const turns = Array.from({ length: 8 }, (_, index) =>
    createTurn(`지난 질문 ${index + 1}`, `지난 답변 ${index + 1}입니다. `.repeat(40)),
  );
  storage.conversations.set(access.id, { ...access, channel, locale: "ko-KR", turns });
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [`vscoke.conversation.v1.${channel}.ko-KR`, JSON.stringify(access)],
  );

  let held: Route | undefined;
  await page.route(channels[channel].route, route => {
    held = route;
  });
  await gotoWithRetry(page, channels[channel].path);
  await expect(page.getByText("지난 질문 8", { exact: true })).toBeAttached();

  return {
    composer: page.getByRole("textbox", { name: channels[channel].textbox }),
    answerWith: async (answer: string) => {
      await expect.poll(() => held).toBeDefined();
      const { conversationId, requestId } = held!.request().postDataJSON() as {
        conversationId: string;
        requestId: string;
      };
      await held!.fulfill({
        json: {
          success: true,
          data: { conversationId, requestId, answer, grounded: true, sources: [] },
        },
      });
    },
  };
};

// 메뉴와 탭을 담은 바깥 틀까지 밀려 올라가면 안 된다.
const getOuterScroll = (page: Page) =>
  page.evaluate(() => {
    let total = document.documentElement.scrollTop;
    for (
      let element = document.getElementById("main-scroll-container")?.parentElement;
      element;
      element = element.parentElement
    )
      total += element.scrollTop;
    return total;
  });

for (const { channel, width, height } of [
  { channel: "main", width: 1280, height: 800 },
  { channel: "resume", width: 1280, height: 800 },
  { channel: "main", width: 390, height: 844 },
  { channel: "resume", width: 390, height: 844 },
] as const) {
  test(`${channel} 채팅은 ${width}px에서 보낸 질문과 답변을 바로 보여준다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { composer, answerWith } = await openLongConversation(page, channel);
    const question = page.getByText("새로 보낸 질문", { exact: true });

    await composer.fill("새로 보낸 질문");
    await composer.press("Enter");
    await expect(question).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(channels[channel].pending)).toBeInViewport();

    await answerWith(`답변 첫 문단입니다.\n\n${"이어지는 긴 답변입니다.\n\n".repeat(40)}`);
    await expect(page.getByText("답변 첫 문단입니다.", { exact: true })).toBeInViewport();
    await expect(question).toBeInViewport({ ratio: 1 });
    expect(await getOuterScroll(page)).toBe(0);

    // 긴 답변을 처음부터 읽을 수 있게 질문을 대화 영역 맨 위로 올린다.
    const [questionBox, frameBox] = await Promise.all([
      question.boundingBox(),
      page
        .locator(
          channel === "resume" && width < 900
            ? '[data-testid="resume-rag-chat-scroll-region"]'
            : "#main-scroll-container",
        )
        .boundingBox(),
    ]);
    expect(questionBox!.y - frameBox!.y).toBeLessThan(80);
  });
}

test("답변을 기다리며 지난 대화를 읽고 있으면 답변이 와도 화면을 옮기지 않는다", async ({
  page,
}) => {
  const { composer, answerWith } = await openLongConversation(page, "main");
  await composer.fill("새로 보낸 질문");
  await composer.press("Enter");
  await expect(page.getByText("새로 보낸 질문", { exact: true })).toBeInViewport();

  const container = page.locator("#main-scroll-container");
  await container.evaluate(element => {
    element.scrollTop = 0;
  });
  await answerWith("뒤늦게 도착한 답변입니다.");
  await expect(page.getByText("뒤늦게 도착한 답변입니다.", { exact: true })).toBeAttached();
  expect(await container.evaluate(element => element.scrollTop)).toBe(0);
});

for (const channel of ["main", "resume"] as const) {
  test(`${channel} 채팅은 여러 줄 질문을 입력창과 말풍선에 모두 보여준다`, async ({ page }) => {
    await mockResumeConversationStorage(page);
    await page.route(channels[channel].route, () => undefined);
    await gotoWithRetry(page, channels[channel].path);

    const composer = page.getByRole("textbox", { name: channels[channel].textbox });
    const emptyHeight = (await composer.boundingBox())!.height;
    const lines = ["첫째 줄", "둘째 줄", "셋째 줄", "넷째 줄"];
    await composer.fill(lines.join("\n"));
    const sizes = await composer.evaluate(element => [element.clientHeight, element.scrollHeight]);
    expect(sizes[0]).toBeGreaterThan(emptyHeight);
    expect(sizes[1]).toBeLessThanOrEqual(sizes[0]);

    // 길어져도 입력창이 대화를 밀어내지 않게 최대 높이에서 멈춘다.
    await composer.fill(Array.from({ length: 40 }, (_, index) => `${index}`).join("\n"));
    expect((await composer.boundingBox())!.height).toBeLessThanOrEqual(144);

    await composer.fill(lines.join("\n"));
    await composer.press("Enter");
    await expect(page.getByText(channels[channel].pending)).toBeVisible();
    const bubble = page.getByText(/^첫째 줄/).and(page.locator(":not(textarea)"));
    expect(await bubble.evaluate(element => (element as HTMLElement).innerText)).toBe(
      lines.join("\n"),
    );
  });
}

test("메인 채팅 질문 말풍선은 배경과 구분되는 글자색을 쓰고 긴 단어를 줄바꿈한다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockResumeConversationStorage(page);
  await page.route(channels.main.route, () => undefined);
  await gotoWithRetry(page, channels.main.path);
  const longWord = "https://example.com/".padEnd(200, "a");
  const composer = page.getByRole("textbox", { name: channels.main.textbox });
  await composer.fill(longWord);
  await composer.press("Enter");

  const bubble = page.getByText(longWord, { exact: true });
  await expect(bubble).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(bubble).toHaveCSS("background-color", "rgb(0, 120, 212)");
  const box = (await bubble.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

for (const { width, height } of [
  { width: 844, height: 390 },
  { width: 640, height: 360 },
]) {
  test(`이력서 채팅은 ${width}x${height}에서 대화를 가리지 않고 화면을 스크롤한다`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openLongConversation(page, "resume");

    const region = page.getByTestId("resume-rag-chat-scroll-region");
    const [clientHeight, scrollHeight] = await region.evaluate(element => [
      element.clientHeight,
      element.scrollHeight,
    ]);
    expect(clientHeight).toBe(scrollHeight);

    const composer = page.getByTestId("resume-rag-question-composer");
    await expect(composer).not.toBeInViewport();
    await page.locator("#main-scroll-container").evaluate(element => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(composer).toBeInViewport({ ratio: 1 });
  });
}

test("메인 채팅은 서버가 알린 모델 이름을 본문 이동 없이 보이고 확인하지 못하면 비운다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let pending: Route | undefined;
  await page.route("**/main-chat/model", route => {
    pending = route;
  });
  await gotoWithRetry(page, "/ja-JP");
  const header = page.locator("main header");
  const label = page.getByTestId("main-chat-model");
  await expect.poll(() => Boolean(pending)).toBe(true);
  const heightBefore = (await header.boundingBox())!.height;
  await pending!.fulfill({ json: { success: true, data: { model: "claude-fixture-9-9" } } });
  await expect(label).toHaveText("Claude Fixture 9.9");
  expect((await header.boundingBox())!.height).toBe(heightBefore);

  pending = undefined;
  await page.reload();
  await expect.poll(() => Boolean(pending)).toBe(true);
  const failed = page.waitForResponse("**/main-chat/model");
  await pending!.fulfill({ status: 404, json: { success: false } });
  await (await failed).finished();
  // 이름은 처음부터 비어 있으므로 실패 처리와 렌더링이 끝난 뒤에도 없는지 확인한다.
  await page.waitForTimeout(500);
  await expect(label).toHaveCount(0);
});

for (const [locale, messages] of [
  ["ko-KR", ko],
  ["en-US", en],
  ["ja-JP", ja],
] as const) {
  test(`${locale} 이력 질문은 쓰지 않는 모델 이름을 알리지 않는다`, async ({ page }) => {
    await mockResumeConversationStorage(page);
    let pending: Route | undefined;
    await page.route("**/resume-rag/chat", route => {
      pending = route;
    });
    await gotoWithRetry(page, `/${locale}/resume/question`);
    const input = page.getByRole("textbox", { name: messages.resumeRag.composerLabel });
    await input.fill("test question");
    await input.press("Enter");
    await expect(page.getByText(messages.resumeRag.pending.title)).toBeVisible();
    const main = page.locator("#main-scroll-container");
    await expect(main).not.toContainText(/codex/i);
    await expect.poll(() => Boolean(pending)).toBe(true);
    await pending!.fulfill({ status: 503, json: { success: false } });
    await expect(
      page.getByText(messages.resumeRag.failure["service-unavailable"].description),
    ).toBeVisible();
    await expect(main).not.toContainText(/codex/i);
  });
}
