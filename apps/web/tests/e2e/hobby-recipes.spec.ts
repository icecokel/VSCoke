import { expect, test } from "@playwright/test";
import {
  escapeRegExp,
  expectPath,
  resolveLocaleAndMessages,
  setHobbyApiAvailable,
  visit,
} from "./test-helpers";

// Next 개발 서버의 60초 fetch 캐시를 우회해 모드 전환을 즉시 검증한다.
test.use({ extraHTTPHeaders: { "Cache-Control": "no-cache" } });

test.afterEach(async ({ request }) => {
  if (process.env.PLAYWRIGHT_RESUME_FIXTURE === "1") await setHobbyApiAvailable(request, true);
});

test.describe("취미 레시피 페이지", () => {
  test("API 장애 시 레시피 페이지가 500 대신 빈 상태를 렌더링한다", async ({ page, request }) => {
    test.skip(
      process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1",
      "장애 제어는 기본 fixture E2E에서 검증한다.",
    );

    const { locale } = await resolveLocaleAndMessages(page);
    const localeRegex = escapeRegExp(locale);

    await visit(page, `/${locale}/hobby/recipes`);
    await expect(page.getByRole("button", { name: /부타동 상세 보기/ })).toBeVisible();
    await setHobbyApiAvailable(request, false);

    await visit(page, `/${locale}/hobby/recipes`);
    await expectPath(page, new RegExp(`^/${localeRegex}/hobby/recipes$`));

    await expect(page.getByRole("heading", { name: "레시피" })).toBeVisible();
    await expect(
      page.getByText("레시피를 불러오지 못했거나 아직 등록된 레시피가 없습니다."),
    ).toBeVisible();
    await expect(page.getByText(/Application error/i)).toHaveCount(0);

    await setHobbyApiAvailable(request, true);
    await page.reload();
    await expect(page.getByRole("button", { name: /부타동 상세 보기/ })).toBeVisible();
  });

  test("API 장애 시 취미 검색 인덱스가 빈 배열을 반환한다", async ({ request }) => {
    test.skip(
      process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1",
      "장애 제어는 기본 fixture E2E에서 검증한다.",
    );

    const healthy = await request.get("/api/hobby-search-index");
    expect((await healthy.json()).data.length).toBeGreaterThan(0);
    await setHobbyApiAvailable(request, false);
    const response = await request.get("/api/hobby-search-index");

    expect(response.status()).toBe(200);
    await expect(response.json()).resolves.toEqual({ data: [] });
    await setHobbyApiAvailable(request, true);
    const recovered = await request.get("/api/hobby-search-index");
    expect((await recovered.json()).data).toEqual((await healthy.json()).data);
  });

  test("레시피 목록을 검색하고 상세 내용을 확인한다", async ({ page }) => {
    const { locale } = await resolveLocaleAndMessages(page);
    const localeRegex = escapeRegExp(locale);

    await visit(page, `/${locale}/hobby/recipes`);
    await expectPath(page, new RegExp(`^/${localeRegex}/hobby/recipes$`));

    await expect(page.getByRole("heading", { name: "레시피" })).toBeVisible();
    await expect(page.getByText("총 8개 레시피")).toBeVisible();
    await expect(page.getByRole("button", { name: /장각구이 상세 보기/ })).toBeVisible();

    const searchInput = page.getByRole("searchbox", { name: "레시피 검색" });
    await expect(searchInput).toBeVisible();
    await searchInput.fill("부타동");

    await expect(page.getByRole("button", { name: /부타동 상세 보기/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /장각구이 상세 보기/ })).toHaveCount(0);

    await page.getByRole("button", { name: /부타동 상세 보기/ }).click();
    await expect(page.getByRole("heading", { name: "부타동" })).toBeVisible();
    // 누른 카드가 사라지므로 초점을 상세 제목으로 옮겨 읽던 위치를 잃지 않게 한다.
    await expect(page.getByRole("heading", { name: "부타동" })).toBeFocused();
    await expect(page.getByText("우동다시 1")).toBeVisible();
    await expect(page.getByText("양파를 얇게 슬라이스해서 충분히 볶는다.")).toBeVisible();

    await page.getByRole("button", { name: "목록으로" }).click();
    await expect(page.getByRole("button", { name: /부타동 상세 보기/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /부타동 상세 보기/ })).toBeFocused();
  });

  test("사이드바와 검색에서 레시피 페이지로 이동한다", async ({ page }) => {
    const { locale, messages } = await resolveLocaleAndMessages(page);
    const localeRegex = escapeRegExp(locale);

    await visit(page, `/${locale}`);

    await page
      .getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.sidebar.explorer)}$`) })
      .first()
      .click();

    const sidebarContent = page.locator("[data-slot='sidebar-content']").first();
    await expect(sidebarContent.getByText("hobby", { exact: true })).toBeVisible();
    await sidebarContent.getByText("hobby", { exact: true }).click();
    await sidebarContent.getByText("recipes.json", { exact: true }).click();
    await expectPath(page, new RegExp(`^/${localeRegex}/hobby/recipes$`));

    await visit(page, `/${locale}`);

    await page
      .getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.sidebar.search)}$`) })
      .first()
      .click();

    const searchInput = page.getByTestId("blog-dashboard-search-input");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("부타동");
    await page
      .getByRole("option", { name: /부타동/ })
      .first()
      .click();
    await expectPath(page, new RegExp(`^/${localeRegex}/hobby/recipes$`));
    await expect(page.getByRole("heading", { name: "부타동", exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: messages.hobby.recipes.backToList }),
    ).toBeVisible();
  });
});
