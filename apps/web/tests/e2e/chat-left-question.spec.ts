import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Route } from "@playwright/test";
import ko from "../../messages/ko-KR.json";
import { gotoWithRetry, mockResumeConversationStorage } from "./test-helpers";

type ChatRequest = { question: string; conversationId: string; requestId: string };

const question = "답변을 기다리다 화면을 떠날 질문";
const answer = "떠난 사이에 저장된 답변";

const channels = {
  main: {
    path: "/",
    route: "**/main-chat",
    textbox: ko.home.mainChat.placeholder,
    pending: ko.home.mainChat.pending,
    failure: ko.home.mainChat.failure.request,
  },
  resume: {
    path: "/resume/question",
    route: "**/resume-rag/chat",
    textbox: ko.resumeRag.composerLabel,
    pending: ko.resumeRag.pending.title,
    failure: ko.resumeRag.failure.request.title,
  },
} as const;

// 서버는 요청한 화면이 사라져도 답변을 끝까지 만들어 저장한다. 응답을 붙들어 그 상황을 만든다.
const holdChat = async (page: Page, route: string) => {
  const storage = await mockResumeConversationStorage(page);
  const requests: ChatRequest[] = [];
  const held: Route[] = [];
  await page.route(route, request => {
    requests.push(request.request().postDataJSON() as ChatRequest);
    held.push(request);
  });

  return {
    requests,
    held,
    saveAnswer: () => {
      const { conversationId, requestId } = requests[0];
      const turn = {
        id: randomUUID(),
        requestId,
        question,
        answer,
        grounded: true,
        sources: [],
        createdAt: new Date().toISOString(),
      };
      storage.conversations.get(conversationId)!.turns.push(turn);
      return { ...turn, conversationId };
    },
  };
};

const getTab = (page: Page, path: string) =>
  page
    .getByTestId("history-tab-rail")
    .locator(`[id="${path}"]`)
    .getByRole("button")
    .and(page.locator(":not([aria-label])"));

for (const channel of ["main", "resume"] as const) {
  const config = channels[channel];

  const askAndHold = async (page: Page) => {
    const chat = await holdChat(page, config.route);
    await gotoWithRetry(page, "/ko-KR/game");
    await gotoWithRetry(page, `/ko-KR${config.path === "/" ? "" : config.path}`);
    const composer = page.getByRole("textbox", { name: config.textbox });
    await composer.fill(question);
    await composer.press("Enter");
    await expect(page.getByText(config.pending)).toBeVisible();
    await expect.poll(() => chat.requests.length).toBe(1);

    return { ...chat, composer };
  };

  const expectWaiting = async (page: Page) => {
    await expect(page.getByText(question, { exact: true })).toBeInViewport();
    await expect(page.getByText(config.pending)).toBeVisible();
  };

  test(`${channel} 채팅은 답변 중에 새로고침해도 이어서 기다린다`, async ({ page }) => {
    const { requests, saveAnswer } = await askAndHold(page);

    await page.reload();
    await expectWaiting(page);

    saveAnswer();
    await expect(page.getByText(answer, { exact: true })).toBeVisible();
    await expect(page.getByText(question, { exact: true })).toHaveCount(1);
    await expect(page.getByText(config.pending)).toHaveCount(0);
    expect(requests).toHaveLength(1);
  });

  test(`${channel} 채팅은 답변 중에 다른 탭에 다녀와도 이어서 기다린다`, async ({ page }) => {
    const { requests, saveAnswer } = await askAndHold(page);

    await getTab(page, "/game").click();
    await expect(page).toHaveURL(/\/ko-KR\/game$/);
    await getTab(page, config.path).click();
    await expectWaiting(page);

    saveAnswer();
    await expect(page.getByText(answer, { exact: true })).toBeVisible();
    expect(requests).toHaveLength(1);
  });

  test(`${channel} 채팅은 떠난 사이에 실패한 질문을 돌아왔을 때 알린다`, async ({ page }) => {
    const { requests, held, composer } = await askAndHold(page);

    await getTab(page, "/game").click();
    await expect(page).toHaveURL(/\/ko-KR\/game$/);
    const failed = page.waitForResponse(config.route);
    await held[0].fulfill({ status: 503, json: { message: "Temporarily unavailable" } });
    await failed;

    await getTab(page, config.path).click();
    const alert = page.getByRole("alert").filter({ hasText: config.failure });
    await expect(alert).toBeVisible();
    await expect(page.getByText(question, { exact: true }).first()).toBeVisible();
    await expect(composer).toHaveValue(question);

    // 다시 보낼 때 같은 요청 ID를 써야 늦게 저장된 답변을 다시 만들지 않는다.
    await alert.getByRole("button", { name: "다시 시도" }).click();
    await expect.poll(() => requests.length).toBe(2);
    expect(requests[1].requestId).toBe(requests[0].requestId);
  });
}

test("답변 중에 떠난 질문도 실제 처리 결과대로 집계하고 돌아오면 답변을 보여준다", async ({
  page,
}) => {
  const events: Array<{ eventName: string; feature?: string; path: string }> = [];
  await page.route("**/usage/events", async route => {
    events.push(route.request().postDataJSON() as (typeof events)[number]);
    await route.fulfill({ status: 202, body: "{}" });
  });
  const { requests, held, saveAnswer } = await holdChat(page, channels.main.route);
  await gotoWithRetry(page, "/ko-KR/game");
  await gotoWithRetry(page, "/ko-KR");
  const composer = page.getByRole("textbox", { name: channels.main.textbox });
  await composer.fill(question);
  await composer.press("Enter");
  await expect.poll(() => requests.length).toBe(1);

  await getTab(page, "/game").click();
  await expect(page).toHaveURL(/\/ko-KR\/game$/);
  await held[0].fulfill({ json: { success: true, data: saveAnswer() } });
  await expect
    .poll(() => events.filter(({ feature }) => feature === "main_chat"))
    .toMatchObject([
      { eventName: "chat_submitted", path: "/ko-KR" },
      { eventName: "chat_completed", path: "/ko-KR" },
    ]);

  await getTab(page, "/").click();
  await expect(page.getByText(answer, { exact: true })).toBeVisible();
  await expect(page.getByText(channels.main.pending)).toHaveCount(0);
});

test("README 질문창은 답변 중에 새로고침해도 이어서 준비한다", async ({ page }) => {
  const { requests, saveAnswer } = await holdChat(page, channels.resume.route);
  await gotoWithRetry(page, "/ko-KR/readme");
  const composer = page.getByRole("textbox", { name: ko.resumeRag.readmeEntry.placeholder });
  await composer.fill(question);
  await composer.press("Enter");
  await expect.poll(() => requests.length).toBe(1);

  await page.reload();
  await expect(page.getByText(ko.resumeRag.readmeEntry.submittingHint)).toBeVisible();
  await expect(composer).toHaveValue(question);

  saveAnswer();
  await page.getByRole("button", { name: ko.resumeRag.readmeEntry.ready }).click();
  await expect(page).toHaveURL(/\/resume\/question\?chatId=/);
  await expect(page.getByText(answer, { exact: true })).toBeVisible();
  expect(requests).toHaveLength(1);
});
