import { expect, test } from "@playwright/test";
import {
  escapeRegExp,
  expectPath,
  fetchResumeDocument,
  loadMessages,
  resolveLocaleAndMessages,
  SUPPORTED_LOCALES,
  type AppMessages,
  type Locale,
  visit,
} from "./test-helpers";

const LANGUAGE_LABEL_KEYS: Record<Locale, keyof AppMessages["common"]> = {
  "ko-KR": "korean",
  "en-US": "english",
  "ja-JP": "japanese",
};

test.describe.configure({ mode: "serial" });

test.describe("i18n 무결성", () => {
  const collectLeafPaths = (value: unknown, prefix = ""): string[] => {
    if (Array.isArray(value)) {
      return value.flatMap((item, index) => collectLeafPaths(item, `${prefix}[${index}]`));
    }

    if (value && typeof value === "object") {
      return Object.entries(value).flatMap(([key, child]) =>
        collectLeafPaths(child, prefix ? `${prefix}.${key}` : key),
      );
    }

    return [prefix];
  };

  test("모든 locale 메시지의 키와 배열 구조가 일치한다", () => {
    const [baseLocale, ...otherLocales] = SUPPORTED_LOCALES;
    const basePaths = collectLeafPaths(loadMessages(baseLocale)).sort();

    for (const locale of otherLocales) {
      expect(collectLeafPaths(loadMessages(locale)).sort(), `${locale} 메시지 구조`).toEqual(
        basePaths,
      );
    }
  });

  test("이력서를 표시하지 않는 화면의 HTML에 이력서 본문을 싣지 않는다", async ({ request }) => {
    const { title, careers } = await fetchResumeDocument(request);
    const html = await (await request.get("/ko-KR")).text();
    for (const text of [title, careers[0].company, careers[0].projects[0].title])
      expect(html).not.toContain(text);
  });

  test("지원 locale 라우트가 올바른 server-rendered 언어로 렌더링된다", async ({ page }) => {
    for (const locale of SUPPORTED_LOCALES) {
      const response = await page.request.get(`/${locale}`);

      expect(response.status()).toBeLessThan(400);
      expect(await response.text()).toContain(`<html lang="${locale}"`);

      await visit(page, `/${locale}`);
      await expectPath(page, new RegExp(`^/${escapeRegExp(locale)}(?:/)?$`));
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
    }
  });

  test("취미 검색 설명이 현재 locale로 요청되고 표시된다", async ({ page }) => {
    const descriptions: Record<Locale, string> = {
      "ko-KR": "재료 2개 · 단계 3개",
      "en-US": "2 ingredients · 3 steps",
      "ja-JP": "材料2件 · 手順3件",
    };

    for (const locale of SUPPORTED_LOCALES) {
      const title = `Hobby fixture ${locale}`;
      let requestedLocale: string | null = null;

      await page.route("**/api/hobby-search-index**", async route => {
        requestedLocale = new URL(route.request().url()).searchParams.get("locale");
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: [
              {
                id: `hobby:${locale}`,
                type: "hobby",
                title,
                description: descriptions[locale],
                path: "/hobby/recipes",
                priority: 210,
              },
            ],
          }),
        });
      });

      await visit(page, `/${locale}`);
      const messages = loadMessages(locale);
      await page
        .getByRole("button", {
          name: new RegExp(`^${escapeRegExp(messages.sidebar.search)}$`),
        })
        .first()
        .click();

      await expect.poll(() => requestedLocale).toBe(locale);
      const searchInput = page.getByTestId("blog-dashboard-search-input");
      await searchInput.fill(title);
      await expect(page.getByText(descriptions[locale], { exact: true })).toBeVisible();

      await page.unroute("**/api/hobby-search-index**");
    }
  });

  test("공개 이력서에 API 문서의 제목과 회사별 역할·프로젝트가 표시된다", async ({
    page,
    request,
  }) => {
    const document = await fetchResumeDocument(request);

    await visit(page, "/ko-KR/readme");
    await page.setViewportSize({ width: 390, height: 844 });
    // 상단 탐색기 줄은 뒤늦게 생기며 본문을 밀어내므로, 그 전에 누르면 클릭이 버튼을 빗나간다.
    await expect(page.getByTestId("sidebar-trigger-mobile")).toBeVisible();

    await expect(page.getByRole("heading", { name: document.title, exact: true })).toBeVisible();
    for (const [index, career] of document.careers.entries()) {
      const header = page.locator(`#career_${index} > header`);
      await expect(header.getByText(career.period, { exact: true })).toBeVisible();
      await expect(header.getByText(career.role, { exact: true })).toBeVisible();
      await expect(
        page.getByRole("heading", { name: career.projects[0].title, exact: true }).first(),
      ).toBeVisible();
    }

    await page.getByRole("button", { name: loadMessages("ko-KR").readmePage.expand }).click();
    const [item] = document.careers
      .flatMap(career => career.projects)
      .flatMap(({ title, descriptions }) =>
        descriptions.map(description => ({ title, description })),
      )
      .filter(({ description }) => description.detail || description.tasks?.length);
    expect(item).toBeDefined();
    const { title, description } = item;
    // 소제목이 없는 이력서는 프로젝트 제목 아래에 본문을 바로 보여 준다.
    const headingName = description.subtitle.trim() || title;
    // 업무 문장의 백틱은 코드 모양으로 바뀌어 글자로는 보이지 않는다.
    const body = description.detail ?? description.tasks![0].replaceAll("`", "");
    const [headingBox, bodyBox] = await Promise.all([
      page.getByRole("heading", { name: headingName, exact: true }).first().boundingBox(),
      page.getByText(body, { exact: true }).first().boundingBox(),
    ]);

    expect(headingBox).not.toBeNull();
    expect(bodyBox).not.toBeNull();
    expect(bodyBox!.y).toBeGreaterThanOrEqual(headingBox!.y + headingBox!.height);
  });

  test("언어 전환 후 URL/쿠키/새로고침/루트 리다이렉트가 일치한다", async ({ page }) => {
    const { locale: currentLocale, messages: currentMessages } =
      await resolveLocaleAndMessages(page);
    const targetLocale = SUPPORTED_LOCALES.find(locale => locale !== currentLocale) as Locale;
    const targetMessages = loadMessages(targetLocale);
    const targetLabel = currentMessages.common[LANGUAGE_LABEL_KEYS[targetLocale]];

    await visit(page, `/${currentLocale}/blog`);

    const menuBar = page.locator("#menubar");
    await expect(menuBar).toHaveCount(1);
    await expect(menuBar.getByRole("button")).toHaveText([
      currentMessages.menu.file,
      currentMessages.menu.language,
      currentMessages.menu.help,
    ]);
    await menuBar.getByText(currentMessages.menu.language, { exact: true }).click();
    await page.getByRole("menuitem", { name: targetLabel }).click();

    await expectPath(page, new RegExp(`^/${escapeRegExp(targetLocale)}/blog(?:/)?$`));
    await expect(menuBar.getByText(targetMessages.menu.file, { exact: true })).toBeVisible();

    const localeCookie = (await page.context().cookies()).find(
      cookie => cookie.name === "NEXT_LOCALE",
    );
    expect(localeCookie?.value).toBe(targetLocale);

    await page.reload();
    await expectPath(page, new RegExp(`^/${escapeRegExp(targetLocale)}/blog(?:/)?$`));
    await expect(menuBar.getByText(targetMessages.menu.file, { exact: true })).toBeVisible();

    const rootResponse = await page.goto("/");
    expect(rootResponse?.status()).toBeLessThan(400);
    await expectPath(page, new RegExp(`^/${escapeRegExp(targetLocale)}(?:/)?$`));
  });
});
