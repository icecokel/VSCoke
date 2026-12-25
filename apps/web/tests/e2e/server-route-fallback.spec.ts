import { expect, test } from "@playwright/test";
import { gameResults } from "../fixtures/game-result";
import { resolveLocaleAndMessages, setGameResultApiAvailable } from "./test-helpers";

test.describe.configure({ mode: "serial" });

// Next 개발 서버의 60초 fetch 캐시를 우회해 장애 전환과 복구를 같은 주소에서 바로 검증한다.
test.use({ extraHTTPHeaders: { "Cache-Control": "no-cache" } });

test.afterEach(async ({ request }) => {
  if (process.env.PLAYWRIGHT_RESUME_FIXTURE === "1") await setGameResultApiAvailable(request, true);
});

test.describe("서버 라우트 API 실패 fallback", () => {
  test("게임 공유 상세 조회 실패 시 서버 예외 대신 404 복구로 처리된다", async ({ page }) => {
    test.setTimeout(120_000);

    const { locale, messages } = await resolveLocaleAndMessages(page);
    const missingResultId = "00000000-0000-4000-8000-000000000000";

    const response = await page.goto(`/${locale}/share/${missingResultId}`);

    expect(response?.status()).toBe(404);
    expect(response).not.toBeNull();
    await expect(response!.text()).resolves.toContain(messages.Game.resultNotFoundTitle);
    await expect(
      page.getByRole("heading", { name: messages.Game.resultNotFoundTitle }),
    ).toBeVisible();
    await expect(page.getByText(/Application error/i)).toHaveCount(0);
  });

  test("게임 결과 API 장애는 결과 없음이 아닌 일시 장애로 안내하고 재시도로 복구된다", async ({
    page,
    request,
  }) => {
    test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
    test.setTimeout(120_000);

    const { locale, messages } = await resolveLocaleAndMessages(page);
    const result = gameResults[1];
    const sharePath = `/${locale}/share/${result.id}`;
    await setGameResultApiAvailable(request, false);

    const response = await page.goto(sharePath);

    expect(response?.status()).toBe(200);
    const main = page.getByRole("main").last();
    await expect(
      main.getByRole("heading", { name: messages.Game.resultUnavailableTitle }),
    ).toBeVisible();
    await expect(page.getByText(messages.Game.resultNotFoundTitle)).toHaveCount(0);
    await expect(page).toHaveTitle(messages.Game.resultUnavailableTitle);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(main.getByRole("link", { name: messages.Game.backToGame })).toHaveAttribute(
      "href",
      `/${locale}/game`,
    );
    const retryLink = main.getByRole("link", { name: messages.Game.resultUnavailableRetry });
    await expect(retryLink).toHaveAttribute("href", sharePath);

    await setGameResultApiAvailable(request, true);
    await retryLink.click();

    await expect(main.getByText(messages.Game.arcadeBasketball.title)).toBeVisible();
    await expect(main.getByText(String(result.score), { exact: true })).toBeVisible();
  });

  test("미리보기 이미지는 없는 결과와 장애 응답을 오래 캐시하지 않는다", async ({ request }) => {
    test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");

    // 라틴 문자만 그리는 언어를 써서 이미지 생성이 외부 글꼴을 내려받지 않게 한다.
    const imagePath = (id: string) => `/en-US/share/${id}/opengraph-image`;

    const missing = await request.get(imagePath("00000000-0000-4000-8000-000000000000"));
    expect(missing.status()).toBe(200);
    expect(missing.headers()["content-type"]).toBe("image/png");
    expect(missing.headers()["cache-control"]).toBe("public, max-age=60");

    await setGameResultApiAvailable(request, false);
    const unavailable = await request.get(imagePath(gameResults[1].id));
    expect(unavailable.status()).toBe(200);
    expect(unavailable.headers()["content-type"]).toBe("image/png");
    expect(unavailable.headers()["cache-control"]).toBe("no-store");
  });
});
