import { expect, test, type Page } from "@playwright/test";
import ko from "../../messages/ko-KR.json";
import en from "../../messages/en-US.json";
import ja from "../../messages/ja-JP.json";
import { gotoWithRetry } from "./test-helpers";

// Google 화면에서 "취소"를 누르면 Google은 이 주소로 돌려보낸다.
const cancelledCallback =
  "/api/auth/callback/google?error=access_denied&iss=https://accounts.google.com";
const localizedMessages = { "ko-KR": ko, "en-US": en, "ja-JP": ja };

/** 로그인 전에 남긴 점수를 한 번만 넣는다. 화면을 옮길 때마다 다시 넣으면 보관 시간을 확인할 수 없다. */
const installPendingScore = (page: Page) =>
  page.addInitScript(() => {
    if (sessionStorage.getItem("__pending-score-installed")) return;
    sessionStorage.setItem("__pending-score-installed", "true");
    localStorage.setItem(
      "pendingScore",
      JSON.stringify({
        gameName: "sky-drop",
        score: 1200,
        timestamp: Date.now(),
        playTime: 42,
        requiresManualLogin: true,
      }),
    );
  });

test.beforeEach(async ({ page }) => {
  await page.route("**/game/ranking*", route => route.fulfill({ json: [] }));
  await page.route("**/api/auth/session", route => route.fulfill({ json: null }));
});

test("Google 취소 콜백은 방문자 언어의 안내 화면으로 이어진다", async ({ request }) => {
  const callback = await request.get(cancelledCallback, { maxRedirects: 0 });
  expect(callback.status()).toBe(302);
  const errorUrl = new URL(callback.headers().location);
  expect(errorUrl.pathname).toBe("/auth/error");
  expect(errorUrl.searchParams.get("error")).toBeTruthy();

  for (const [language, locale] of [
    ["ko", "ko-KR"],
    ["en", "en-US"],
    ["ja", "ja-JP"],
  ]) {
    const localized = await request.get(`/auth/error${errorUrl.search}`, {
      maxRedirects: 0,
      headers: { "Accept-Language": language },
    });
    expect(localized.status()).toBe(307);
    const location = new URL(localized.headers().location);
    expect(`${location.pathname}${location.search}`).toBe(
      `/${locale}/auth/error${errorUrl.search}`,
    );
  }
});

for (const [locale, { signInError, historyTabs }] of Object.entries(localizedMessages)) {
  test(`${locale} 안내 화면에서 보던 게임과 남겨 둔 점수로 돌아간다`, async ({
    page,
    context,
    baseURL,
  }) => {
    const gamePath = `/${locale}/game/sky-drop`;
    await installPendingScore(page);
    await gotoWithRetry(page, gamePath);
    await expect(page.getByTestId("sky-drop-final-score")).toHaveText("1,200");
    // Auth.js가 로그인 시작 때 남기는 쿠키. 실제 로그인 요청은 Google 설정을 읽으러 나가므로 보내지 않는다.
    await context.addCookies([
      { name: "authjs.callback-url", value: `${baseURL}${gamePath}`, url: baseURL },
    ]);

    await gotoWithRetry(page, `/${locale}/auth/error?error=OAuthCallbackError`);
    await expect(page.getByRole("heading", { level: 1, name: signInError.title })).toBeVisible();
    await expect(page.getByRole("button", { name: signInError.retry })).toBeEnabled();
    await expect(
      page
        .getByTestId("history-tab-rail")
        .getByRole("button", { name: historyTabs.signInError, exact: true }),
    ).toBeVisible();

    const back = page.getByRole("link", { name: signInError.back });
    await expect(back).toHaveAttribute("href", gamePath);
    await back.click();
    await expect(page).toHaveURL(gamePath);
    await expect(page.getByTestId("sky-drop-final-score")).toHaveText("1,200");
  });
}

for (const [name, callbackUrl] of [
  ["쿠키가 없으면", undefined],
  ["쿠키가 다른 사이트 주소이면", "https://other.example/ko-KR/game/sky-drop"],
  ["쿠키가 사이트 화면이 아니면", "/api/auth/signin"],
] as const) {
  test(`${name} 주소의 callbackUrl을 따르지 않고 Game Center로 안내한다`, async ({
    page,
    context,
    baseURL,
  }) => {
    const { signInError } = ko;
    if (callbackUrl) {
      await context.addCookies([{ name: "authjs.callback-url", value: callbackUrl, url: baseURL }]);
    }
    await gotoWithRetry(
      page,
      `/ko-KR/auth/error?error=OAuthCallbackError&callbackUrl=${encodeURIComponent("https://other.example/ko-KR/game")}`,
    );
    await expect(page.getByRole("heading", { level: 1, name: signInError.title })).toBeVisible();
    await expect(page.getByRole("link", { name: signInError.back })).toHaveCount(0);
    await expect(page.getByRole("link", { name: signInError.gameCenter })).toHaveAttribute(
      "href",
      "/ko-KR/game",
    );
    await expect(page.locator("a[href*='other.example']")).toHaveCount(0);
  });
}

test("다시 로그인은 보던 화면을 복귀 주소로 넘기고, 요청이 실패하면 다시 누를 수 있다", async ({
  page,
  context,
  baseURL,
}) => {
  const { signInError } = ko;
  const gamePath = "/ko-KR/game/sky-drop";
  await page.route("**/api/auth/providers", route =>
    route.fulfill({ json: { google: { id: "google", name: "Google", type: "oidc" } } }),
  );
  await page.route("**/api/auth/csrf", route =>
    route.fulfill({ json: { csrfToken: "test-csrf-token" } }),
  );
  const callbackUrls: Array<string | null> = [];
  await page.route("**/api/auth/signin/google*", async route => {
    callbackUrls.push(new URLSearchParams(route.request().postData() ?? "").get("callbackUrl"));
    // 첫 요청은 연결 실패, 두 번째 요청은 Google 화면 대신 복귀 주소로 보낸다.
    if (callbackUrls.length === 1) await route.abort();
    else await route.fulfill({ json: { url: `${baseURL}${gamePath}` } });
  });
  await context.addCookies([
    { name: "authjs.callback-url", value: `${baseURL}${gamePath}`, url: baseURL },
  ]);
  await gotoWithRetry(page, "/ko-KR/auth/error?error=OAuthCallbackError");

  const retry = page.getByRole("button", { name: signInError.retry });
  await retry.click();
  await expect(page.getByText(signInError.retryFailed, { exact: true })).toBeVisible();
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(page).toHaveURL(gamePath);
  expect(callbackUrls).toEqual([gamePath, gamePath]);
});
