import type KoreanMessages from "../../messages/ko-KR.json";
import type { ResumeDocument } from "@/services/resume-service";
import type { ResumeRagSource } from "@/features/resume-rag/types";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import type { APIRequestContext, Route } from "@playwright/test";
import path from "node:path";
import { expect, Page } from "@playwright/test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderChatAnswer } from "../../src/lib/chat-answer";
import { createTranslator } from "next-intl";

export const SUPPORTED_LOCALES = ["ko-KR", "en-US", "ja-JP"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
const DEFAULT_PLAYWRIGHT_LOCALE: Locale = "ko-KR";
/** 이력서 본문은 한국어로만 제공하므로 PLAYWRIGHT_LOCALE과 무관하게 한국어 화면으로 검증한다. */
export const resumeLocale: Locale = "ko-KR";

export interface AppMessages {
  hobby: typeof KoreanMessages.hobby;
  resumePreview: typeof KoreanMessages.resumePreview;
  readmePage: typeof KoreanMessages.readmePage;
  common: {
    close: string;
    korean: string;
    english: string;
    japanese: string;
  };
  menu: {
    file: string;
    openProject: string;
    language: string;
    help: string;
    preparing: string;
    cancel: string;
    open: string;
  };
  home: {
    mainChat: typeof KoreanMessages.home.mainChat;
    primaryCta: string;
    secondaryCta: string;
    cards: {
      readmeTitle: string;
      blogDashboardTitle: string;
      gameTitle: string;
    };
  };
  historyTabs: typeof KoreanMessages.historyTabs;
  notFound: {
    title: string;
    descPrefix: string;
    descSuffix: string;
  };
  sidebar: {
    explorer: string;
    mobileDescription: string;
    search: string;
    searchPlaceholder: string;
    searchResultCount: string;
    searchLoading: string;
    searchLoadError: string;
    searchRetry: string;
    searchNoResult: string;
  };
  Share: {
    qrTitle: string;
    qrDescription: string;
    share: string;
    copied: string;
    qr: string;
    copyLink: string;
    shareFail: string;
  };
  Game: {
    start: string;
    exit: string;
    loginAndSubmit: string;
    skyDrop: typeof KoreanMessages.Game.skyDrop;
    skyDropDesc: string;
    pokeLoungeTitle: string;
    beatJev: typeof KoreanMessages.Game.beatJev;
    arcadeBasketball: typeof KoreanMessages.Game.arcadeBasketball;
    apiUnavailable: string;
    leaderboardEmpty: string;
    loadFailed: string;
    resultNotFoundTitle: string;
    resultUnavailableTitle: string;
    resultUnavailableRetry: string;
    playNow: string;
    goToDashboard: string;
    backToGame: string;
    notEnoughLetters: string;
    wordleTitle: string;
    viewOtherGames: string;
    wordleWonTitle: string;
    wordleWonDescription: string;
    wordleLostTitle: string;
    wordleLostDescription: string;
    wordleTileCorrect: string;
    wordleTilePresent: string;
    wordleTileAbsent: string;
  };
  blog: {
    title: string;
    backToList: string;
    detail: { copyCode: string };
  };
  profile: {
    copyPhone: string;
    sendEmail: string;
    call: string;
  };
  resume: {
    viewDescription: string;
    backToResume: string;
    personalProjects: {
      title: string;
      viewDescription: string;
    };
  };
}

export const LOCALE_PATH_REGEX = /\/(ko-KR|en-US|ja-JP)(?=\/|$)/;

export const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const loadMessages = (locale: Locale): AppMessages => {
  const filePath = path.join(process.cwd(), "messages", `${locale}.json`);
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as AppMessages;
};

export const expectPath = async (page: Page, regex: RegExp, timeout = 15000) => {
  await expect.poll(() => new URL(page.url()).pathname, { timeout }).toMatch(regex);
};

export const resolveLocaleAndMessages = async (page: Page) => {
  const locale = (process.env.PLAYWRIGHT_LOCALE as Locale | undefined) ?? DEFAULT_PLAYWRIGHT_LOCALE;
  const response = await gotoWithRetry(page, `/${locale}`);

  expect(response?.status(), `${response?.url()} 응답 상태가 비정상입니다.`).toBeLessThan(400);
  const match = new URL(response!.url()).pathname.match(LOCALE_PATH_REGEX);
  expect(match).toBeTruthy();
  expect(match![1]).toBe(locale);
  await expect(page.locator("#menubar")).toBeVisible();

  return { locale, messages: loadMessages(locale) };
};

export const gotoWithRetry = async (page: Page, routePath: string) => {
  const attempts = 4;
  let latest: Awaited<ReturnType<Page["goto"]>> | null = null;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      latest = await page.goto(routePath);
      if ((latest?.status() ?? 500) < 400) {
        break;
      }
    } catch (error) {
      lastError = error;
    }

    await page.waitForLoadState("domcontentloaded").catch(() => {});
    await page.waitForTimeout(250 * (attempt + 1));
  }

  if (lastError && !latest) {
    throw lastError;
  }
  expect(latest?.status(), `${routePath} 응답 상태가 비정상입니다.`).toBeLessThan(400);
  return latest;
};

export const visit = async (page: Page, routePath: string) => {
  await gotoWithRetry(page, routePath);
  await expect(page.locator("#menubar")).toBeVisible();
};

export const setHobbyApiAvailable = async (request: APIRequestContext, available: boolean) => {
  expect(process.env.PLAYWRIGHT_RESUME_FIXTURE).toBe("1");
  const response = await request.post(
    `${process.env.NEXT_PUBLIC_API_URL}/__test__/hobby-availability?available=${available}`,
  );
  expect(response.status()).toBe(204);
};

export const setGameResultApiAvailable = async (request: APIRequestContext, available: boolean) => {
  expect(process.env.PLAYWRIGHT_RESUME_FIXTURE).toBe("1");
  const response = await request.post(
    `${process.env.NEXT_PUBLIC_API_URL}/__test__/game-result-availability?available=${available}`,
  );
  expect(response.status()).toBe(204);
};

export const readFirstBlogSlug = (): string => {
  return "journal/hello-world";
};

export const readFirstResumeSlug = (): string => {
  const resumeRoot = path.join(process.cwd(), "resume-detail");
  const files = fs
    .readdirSync(resumeRoot)
    .filter(file => file.endsWith(".mdx"))
    .sort();

  if (files.length === 0) {
    throw new Error("resume-detail 항목을 찾을 수 없습니다.");
  }

  return files[0].replace(/\.mdx$/, "");
};

export const waitForHistoryHydration = async (page: Page) => {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          try {
            const raw = localStorage.getItem("vscoke-history");
            if (!raw) return false;
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed);
          } catch {
            return false;
          }
        }),
      { timeout: 10000 },
    )
    .toBe(true);
};

export const getHistorySnapshot = async (page: Page) => {
  return page.evaluate(() => {
    const raw = localStorage.getItem("vscoke-history");
    if (!raw) return [];

    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
};

export const waitForHistoryPaths = async (page: Page, expectedPathSuffixes: string[]) => {
  await expect
    .poll(async () => {
      const current = await getHistorySnapshot(page);
      const paths = current.map((item: { path: string }) => item.path);

      return expectedPathSuffixes.every(expectedPath =>
        paths.some((pathValue: string) => pathValue.endsWith(expectedPath)),
      );
    })
    .toBe(true);
};

export const expectWordleKeyboardButtons = async (page: Page, minimum = 20) => {
  const keyboardButtons = page.locator("footer button");

  await expect(keyboardButtons.first()).toBeVisible();

  await expect
    .poll(async () => keyboardButtons.count(), { timeout: 8000 })
    .toBeGreaterThanOrEqual(minimum);
};

export const mockWordleWord = async (page: Page, word = "apple") => {
  let requestCount = 0;

  await page.route("**/wordle/word", async route => {
    requestCount += 1;

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { word } }),
    });
  });

  return {
    getRequestCount: () => requestCount,
  };
};

export const mockBeatJevAvailability = async (page: Page, enabled = true) => {
  await page.route("**/beat-jev/status", route =>
    route.fulfill({ json: { success: true, data: { enabled } } }),
  );
};

export const conversationResponse = (
  route: Route,
): { conversationId: string; requestId: string } => {
  const request = route.request().postDataJSON() as { conversationId: string; requestId: string };
  return { conversationId: request.conversationId, requestId: request.requestId };
};

export type MockResumeTurn = {
  id: string;
  requestId: string;
  question: string;
  answer: string;
  grounded: boolean;
  sources: ResumeRagSource[];
  createdAt: string;
};

export const mockResumeConversationStorage = async (page: Page) => {
  const conversations = new Map<
    string,
    {
      id: string;
      token: string;
      channel: string;
      locale: string;
      resumeKey?: string;
      expiresAt: string;
      turns: MockResumeTurn[];
    }
  >();
  const deleted: string[] = [];
  const restored: string[] = [];
  await page.route("**/resume-rag/conversations**", async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() === "POST" && pathname.endsWith("/conversations")) {
      const input = request.postDataJSON() as {
        channel: string;
        locale: string;
        resumeKey?: string;
      };
      const access = {
        id: randomUUID(),
        token: "a".repeat(64),
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      };
      conversations.set(access.id, { ...access, ...input, turns: [] });
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: access }),
      });
      return;
    }
    const id = pathname.split("/").at(-1) ?? "";
    const conversation = conversations.get(id);
    if (!conversation || request.headers()["x-resume-conversation-token"] !== conversation.token) {
      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ message: "Conversation not found" }),
      });
      return;
    }
    if (request.method() === "DELETE") {
      conversations.delete(id);
      deleted.push(id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { deleted: true } }),
      });
      return;
    }
    restored.push(id);
    const { token: omitted, ...history } = conversation;
    void omitted;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: history }),
    });
  });
  return { conversations, deleted, restored };
};

/** 이력서 본문은 DB 버전으로 바뀌므로 화면과 같은 API 응답을 기준으로 삼는다. */
export const fetchResumeDocument = async (
  request: APIRequestContext,
  resumeKey = "pe",
): Promise<ResumeDocument> => {
  const response = await request.get(
    `${process.env.NEXT_PUBLIC_API_URL}/resume?locale=ko-KR&resume=${resumeKey}`,
  );
  expect(response.ok()).toBe(true);
  return (await response.json()).data as ResumeDocument;
};

export const verifyResumeSearchAnchors = async (
  page: Page,
  resumeKey: "pe" | "fe",
  isMobile = false,
) => {
  const messages = loadMessages("ko-KR");
  const document = await fetchResumeDocument(page.request, resumeKey);
  const career = document.careers.find(item => item.id === "oprimed")!;
  const projects = career.projects.filter(project => !project.fileRef);
  expect(projects.length).toBeGreaterThanOrEqual(2);
  const fragment = (projectId: string) =>
    `#${encodeURIComponent(`resume-project:oprimed:${projectId}`)}`;
  const path = (projectId: string) => `/readme?resume=${resumeKey}${fragment(projectId)}`;
  const expectTarget = async (projectId: string) => {
    const project = career.projects.find(item => item.id === projectId)!;
    const heading = page
      .locator(`[id="resume-project:oprimed:${projectId}"] > header`)
      .getByRole("heading", { name: project.title, exact: true });
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        const [target, container] = await Promise.all([
          heading.boundingBox(),
          page.locator("#main-scroll-container").boundingBox(),
        ]);
        return Math.round(target!.y - container!.y);
      })
      .toBeGreaterThanOrEqual(0);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  };
  const selectProject = async (projectId: string) => {
    if (isMobile) await page.getByTestId("sidebar-trigger-mobile").click();
    const panel = isMobile
      ? page.getByRole("dialog")
      : page.locator("[data-slot='sidebar-content']");
    await (isMobile ? panel : page)
      .getByRole("button", { name: messages.sidebar.search, exact: true })
      .click();
    await panel.getByRole("combobox").fill(career.company);
    const option = panel.getByRole("option").filter({ hasText: path(projectId) });
    await expect(option).toBeVisible();
    await option.click();
    if (isMobile) await expect(panel).toBeHidden();
    await expect(page).toHaveURL(`/ko-KR${path(projectId)}`);
    await expectTarget(projectId);
  };

  await gotoWithRetry(page, `/ko-KR?resume=${resumeKey}`);
  const first = projects[1].id;
  const second = projects[0].id;
  await selectProject(first);
  const projectIds = await page
    .locator('article[id^="resume-project:"]')
    .evaluateAll(elements => elements.map(element => element.id));
  expect(projectIds).toHaveLength(document.careers.flatMap(item => item.projects).length);
  expect(new Set(projectIds).size).toBe(projectIds.length);
  const tabs = page.getByTestId("history-tab-rail").locator("div[id]");
  const tabCount = await tabs.count();
  await page.reload();
  await expectTarget(first);
  await expect(tabs).toHaveCount(tabCount);
  await selectProject(second);
  await expect(tabs).toHaveCount(tabCount);
  await page.goBack();
  await expect(page).toHaveURL(`/ko-KR${path(first)}`);
  await expectTarget(first);
  await page.goForward();
  await expect(page).toHaveURL(`/ko-KR${path(second)}`);
  await expectTarget(second);

  let currentLocale: Locale = "ko-KR";
  for (const [locale, language] of [
    ["en-US", "english"],
    ["ja-JP", "japanese"],
    ["ko-KR", "korean"],
  ] as const) {
    const currentMessages = loadMessages(currentLocale);
    if (isMobile) await page.getByTestId("sidebar-trigger-mobile").click();
    const menu = isMobile ? page.getByRole("dialog") : page.locator("#menubar");
    await menu.getByRole("button", { name: currentMessages.menu.language, exact: true }).click();
    await page
      .getByRole("menuitem", { name: currentMessages.common[language], exact: true })
      .click();
    await expect(page).toHaveURL(`/${locale}${path(second)}`);
    if (locale === "ko-KR") await expectTarget(second);
    else await expect(page.getByTestId("resume-locale-unavailable")).toBeVisible();
    await expect(tabs).toHaveCount(tabCount);
    currentLocale = locale;
  }
  await gotoWithRetry(page, `/ko-KR?resume=${resumeKey}`);
  await gotoWithRetry(page, `/ko-KR${path(second)}`);
  await expectTarget(second);
  await expect(tabs).toHaveCount(tabCount);
};

const htmlEntities: Record<string, string> = {
  lt: "<",
  gt: ">",
  quot: '"',
  "#x27": "'",
  amp: "&",
};

/** 채팅 화면이 답변 마크다운을 렌더한 뒤 보이는 텍스트. 원문 마크다운과 화면 텍스트를 비교할 때 쓴다. */
export const chatAnswerText = (answer: string): string =>
  renderToStaticMarkup(createElement(Fragment, null, renderChatAnswer(answer)))
    .replace(/<[^>]*>/g, "")
    .replace(/&(lt|gt|quot|#x27|amp);/g, (_, entity: string) => htmlEntities[entity]);

// 복수형 같은 ICU 문법이 들어간 문구도 화면과 같은 방식으로 만든다. 단순 치환은 plural을 풀지 못한다.
export const formatMessage = (
  locale: string,
  message: string,
  values: Record<string, string | number>,
): string => createTranslator({ locale, messages: { message } })("message", values);
