import { expect, test, type Page } from "@playwright/test";
import ko from "../../messages/ko-KR.json";
import en from "../../messages/en-US.json";
import ja from "../../messages/ja-JP.json";
import { gotoWithRetry } from "./test-helpers";

const copy = ko.Game.arcadeBasketball;
const route = "/ko-KR/game/arcade-basketball";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/session", response => response.fulfill({ json: null }));
});

test("농구 랭킹을 표로 보여 주고 시작 버튼으로 게임 장면에 진입한다", async ({ page }) => {
  let rankingType = "";
  await page.route("**/game/ranking*", response => {
    rankingType = new URL(response.request().url()).searchParams.get("gameType") ?? "";
    return response.fulfill({
      json: [
        {
          rank: 1,
          score: 24,
          createdAt: "2026-11-21T00:00:00Z",
          user: { displayName: "JUMP SHOT" },
        },
        {
          rank: 2,
          score: 18,
          createdAt: "2026-11-21T00:00:00Z",
          user: { displayName: "민트초코" },
        },
      ],
    });
  });
  await gotoWithRetry(page, route);
  await expect(page.getByRole("table", { name: copy.rankingTitle })).toContainText("JUMP SHOT");
  expect(rankingType).toBe("ARCADE_BASKETBALL");
  await expect(page.getByTestId("basketball-time")).toHaveCount(0);
  await page.getByRole("button", { name: copy.start, exact: true }).click();
  await expect(page.getByTestId("basketball-ready")).toHaveCount(0);
  await expect(page.getByTestId("basketball-countdown")).toHaveText("3");
  await expect(page.getByTestId("basketball-time")).toHaveText("00:30");
});

test("랭킹 장애를 재시도해 빈 랭킹으로 복구하고 게임을 시작한다", async ({ page }) => {
  let isAvailable = false;
  await page.route("**/game/ranking*", response =>
    response.fulfill(isAvailable ? { json: [] } : { status: 503, json: {} }),
  );
  await gotoWithRetry(page, route);
  await expect(page.getByText(ko.Game.apiUnavailable)).toBeVisible();
  await expect(page.getByRole("button", { name: copy.start, exact: true })).toBeEnabled();
  isAvailable = true;
  await page.getByRole("button", { name: copy.retry }).click();
  await expect(page.getByText(ko.Game.leaderboardEmpty)).toBeVisible();
});

const fullRanking = Array.from({ length: 10 }, (_, index) => ({
  rank: index + 1,
  score: 24 - index * 2,
  createdAt: "2026-11-21T00:00:00Z",
  user: { displayName: `player ${index + 1}` },
}));
const openLobbyWithRanking = async (page: Page, locale: string) => {
  await page.route("**/game/ranking*", response => response.fulfill({ json: fullRanking }));
  await gotoWithRetry(page, `/${locale}/game/arcade-basketball`);
  const lobby = page.getByTestId("basketball-ready");
  await expect(lobby.getByRole("row")).toHaveCount(fullRanking.length + 1);
  return lobby;
};

for (const viewport of [
  { width: 1280, height: 600 },
  { width: 1024, height: 600 },
  { width: 1366, height: 650 },
]) {
  test(`낮은 창 ${viewport.width}×${viewport.height}의 시작 화면이 스크롤 없이 다 보인다`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    for (const [locale, messages] of [
      ["ko-KR", ko],
      ["en-US", en],
      ["ja-JP", ja],
    ] as const) {
      const lobby = await openLobbyWithRanking(page, locale);
      await expect(
        lobby.getByRole("button", { name: messages.Game.arcadeBasketball.start, exact: true }),
      ).toBeInViewport({ ratio: 1 });
      expect(await lobby.evaluate(element => element.scrollHeight - element.clientHeight)).toBe(0);
    }
  });
}

test("가로로 든 휴대폰처럼 내용이 넘치는 화면에서도 시작 버튼은 아래에 붙어 보인다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const lobby = await openLobbyWithRanking(page, "ko-KR");
  expect(
    await lobby.evaluate(element => element.scrollHeight - element.clientHeight),
  ).toBeGreaterThan(0);
  const start = lobby.getByRole("button", { name: copy.start, exact: true });
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click();
  await expect(page.getByTestId("basketball-countdown")).toHaveText("3");
});

test("로그인 복귀 후 농구 결과를 한 번 제출하고 등수를 표시한다", async ({ page }) => {
  const now = Date.now();
  let submissions = 0;
  await page.addInitScript(
    ({ now }) => {
      sessionStorage.setItem(
        "vscoke-basketball-pending-score",
        JSON.stringify({
          score: 12,
          timestamp: now,
          stats: { attempts: 10, baskets: 8, perfectShots: 2, bestStreak: 4 },
        }),
      );
    },
    { now },
  );
  await page.route("**/api/auth/session", response =>
    response.fulfill({
      json: {
        user: { id: "ranking-user" },
        idToken: "test-id-token",
        idTokenExpiresAt: Math.floor(now / 1000) + 3600,
        expires: new Date(now + 3600000).toISOString(),
      },
    }),
  );
  await page.route("**/game/result", async response => {
    submissions += 1;
    expect(response.request().headers().authorization).toBe("Bearer test-id-token");
    expect(response.request().postDataJSON()).toEqual({
      gameType: "ARCADE_BASKETBALL",
      score: 12,
      playTime: 30,
    });
    await response.fulfill({
      json: {
        id: "223e4567-e89b-42d3-a456-426614174000",
        gameType: "ARCADE_BASKETBALL",
        score: 12,
        rank: 3,
        bestScore: 15,
        allTimeRank: 2,
        weeklyRank: 2,
        createdAt: new Date(now).toISOString(),
        user: { displayName: "Player" },
      },
    });
  });
  await gotoWithRetry(page, route);
  await expect(page.getByTestId("basketball-result")).toBeVisible();
  await expect(page.getByTestId("basketball-stats").locator("dd")).toHaveText(["80%", "4", "2"]);
  await expect(page.getByTestId("basketball-score-submit")).toContainText(
    copy.rankResult.replace("{rank}", "2").replace("{best}", "15"),
  );
  expect(submissions).toBe(1);
  expect(
    await page.evaluate(() => sessionStorage.getItem("vscoke-basketball-pending-score")),
  ).toBeNull();
});
