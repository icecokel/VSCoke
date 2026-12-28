import { expect, test, type Locator } from "@playwright/test";
import { gameResults } from "../fixtures/game-result";
import { gotoWithRetry, resolveLocaleAndMessages, visit } from "./test-helpers";

const [skyDropResult, basketballResult] = gameResults;

// 결과 영역은 아래에서 올라오며 나타난다. 움직임이 끝난 위치를 재야 겹침을 놓치지 않는다.
const waitForEntrance = (main: Locator) =>
  main.evaluate(async element => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map(animation => animation.finished),
    );
  });

test.describe("게임 결과 공유 화면", () => {
  test.beforeEach(() => {
    test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
  });

  test("스카이 드롭 공유 카드는 저장된 점수와 해당 기록의 이미지 주소를 쓴다", async ({
    request,
  }) => {
    const route = `/ko-KR/share/${skyDropResult.id}`;
    const html = await (await request.get(route)).text();
    const imagePath = `${route}/opengraph-image`;
    expect(html).toContain(
      `property="og:title" content="Sky Drop · ${skyDropResult.score.toLocaleString("ko-KR")}점"`,
    );
    expect(html).toContain(`property="og:image" content="https://vscoke.icecoke.kr${imagePath}"`);
    expect(html).toContain(`name="twitter:image" content="https://vscoke.icecoke.kr${imagePath}"`);
    const image = await request.get(imagePath);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/png");
    const png = await image.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  for (const { result, titleKey, titleColor, playPath } of [
    {
      result: skyDropResult,
      titleKey: "skyDrop",
      titleColor: "rgb(78, 205, 196)",
      playPath: "/game/sky-drop",
    },
    {
      result: basketballResult,
      titleKey: "arcadeBasketball",
      titleColor: "rgb(255, 217, 61)",
      playPath: "/game/arcade-basketball",
    },
  ] as const) {
    test(`${result.gameType} 결과는 해당 게임의 제목과 플레이 링크를 보여 준다`, async ({
      page,
    }) => {
      const { locale, messages } = await resolveLocaleAndMessages(page);

      await visit(page, `/${locale}/share/${result.id}`);

      const main = page.getByRole("main").last();
      const title = main.getByText(messages.Game[titleKey].title);
      await expect(title).toBeVisible();
      await expect(title).toHaveCSS("color", titleColor);
      await expect(main.getByText(result.score.toLocaleString(), { exact: true })).toBeVisible();
      await expect(main.getByRole("link", { name: messages.Game.playNow })).toHaveAttribute(
        "href",
        `/${locale}${playPath}`,
      );
    });
  }

  for (const viewport of [
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 375, height: 667 },
    { width: 667, height: 375 },
  ]) {
    test(`${viewport.width}×${viewport.height}에서 뒤로가기 링크가 날짜와 겹치지 않는다`, async ({
      page,
    }) => {
      const { locale, messages } = await resolveLocaleAndMessages(page);
      await page.setViewportSize(viewport);

      // 좁은 화면에는 메뉴바가 없어 메뉴바를 기다리는 visit을 쓰지 않는다.
      await gotoWithRetry(page, `/${locale}/share/${basketballResult.id}`);

      const main = page.getByRole("main").last();
      const backLink = main.getByRole("link", { name: messages.Game.goToDashboard }).first();
      const date = main.getByText(
        new Date(basketballResult.createdAt).toLocaleDateString(locale, {
          year: "numeric",
          month: "long",
          day: "numeric",
        }),
        { exact: true },
      );
      await expect(backLink).toBeVisible();
      await expect(date).toBeVisible();
      await waitForEntrance(main);

      const backLinkBox = (await backLink.boundingBox())!;
      const dateBox = (await date.boundingBox())!;
      expect(backLinkBox.y + backLinkBox.height).toBeLessThanOrEqual(dateBox.y);

      // 좁은 화면에서 제목이나 버튼이 화면 밖으로 밀려나지 않아야 한다.
      const overflow = await main.evaluate(element => element.scrollWidth - element.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("넓은 화면에서는 결과가 화면 가운데에 온다", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const { locale, messages } = await resolveLocaleAndMessages(page);

    await visit(page, `/${locale}/share/${basketballResult.id}`);

    const main = page.getByRole("main").last();
    const mainBox = (await main.boundingBox())!;
    const backLinkBox = (await main
      .getByRole("link", { name: messages.Game.goToDashboard })
      .first()
      .boundingBox())!;

    expect(backLinkBox.y - mainBox.y).toBe(24);
    expect(backLinkBox.x - mainBox.x).toBe(24);
    await waitForEntrance(main);
    const gaps = await main.evaluate(element => {
      const mainRect = element.getBoundingClientRect();
      const contentRect = element.lastElementChild!.getBoundingClientRect();
      return {
        above: contentRect.top - mainRect.top,
        below: mainRect.bottom - contentRect.bottom,
      };
    });
    expect(Math.abs(gaps.above - gaps.below)).toBeLessThanOrEqual(1);
  });
});
