import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import ko from "../../messages/ko-KR.json";
import en from "../../messages/en-US.json";
import type { ResumeDocument } from "@/services/resume-service";
import { gotoWithRetry, waitForHistoryPaths } from "./test-helpers";

const article = "/blog/journal/user-flow-logging-429-investigation";
const comparison = "/blog/dev/postgresql-clickhouse-comparison";
const scrollContainer = (page: Page) => page.locator("#main-scroll-container");
const readProgress = (page: Page) =>
  scrollContainer(page).evaluate(
    element => element.scrollTop / (element.scrollHeight - element.clientHeight),
  );
const expectProgress = async (page: Page, expected: number) => {
  await expect.poll(async () => Math.abs((await readProgress(page)) - expected)).toBeLessThan(0.05);
  await expect
    .poll(async () =>
      Math.abs(
        Number(await page.getByRole("progressbar").getAttribute("aria-valuenow")) - expected * 100,
      ),
    )
    .toBeLessThanOrEqual(5);
};
const scrollToProgress = async (page: Page, progress: number) => {
  await expect(page.getByTestId("blog-outline")).toBeVisible();
  // 목차의 hydration과 초기 컨테이너 스크롤 처리가 끝난 뒤 사용자 스크롤을 시작한다.
  await page.evaluate(
    () =>
      new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await scrollContainer(page).evaluate((element, value) => {
    element.scrollTop = (element.scrollHeight - element.clientHeight) * value;
  }, progress);
  await expectProgress(page, progress);
};
/** 읽기 위치는 첫 복원 때 이력 항목에 표시를 남긴다. 그 전에 한 스크롤은 복원이 덮어쓴다. */
const waitForReadingPosition = async (page: Page) => {
  await expect
    .poll(() => page.evaluate(() => typeof window.history.state?.vscokeBlogReadingEntry))
    .toBe("string");
};
const openBlog = async (page: Page, path: string) => {
  const mobileTrigger = page.getByTestId("sidebar-trigger-mobile");
  const isMobile = await mobileTrigger.isVisible();
  const searchButton = page.getByRole("button", { name: ko.sidebar.search, exact: true });
  if (isMobile) {
    await expect(mobileTrigger).toBeVisible();
    await mobileTrigger.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(searchButton).toHaveAttribute("data-active", "false");
    await searchButton.click();
  } else if (!(await page.getByTestId("blog-dashboard-search-input").isVisible())) {
    await searchButton.click();
  }
  await page
    .getByTestId("blog-dashboard-search-input")
    .fill(path === comparison ? "PostgreSQL" : "429");
  await page.locator("[data-slot='sidebar-content'] li > button").filter({ hasText: path }).click();
  await expect(page).toHaveURL(`/ko-KR${path}`);
  await expect(page.getByTestId("blog-post")).toBeVisible();
  if (isMobile) {
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(mobileTrigger).toBeVisible();
  }
};

const viewAllLink = (page: Page) =>
  page.getByRole("link", { name: ko.blog.dashboardViewAll, exact: true });

test.describe("문서 읽기 상태 복원", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/usage/events", route =>
      route.fulfill({ status: 202, contentType: "application/json", body: "{}" }),
    );
  });

  for (const key of ["pe", "fe"]) {
    test(`${key} 경력 상세에서 원래 이력서의 회사 섹션으로 복귀한다`, async ({ page, request }) => {
      const { data: document }: { data: ResumeDocument } = await (
        await request.get(`${process.env.NEXT_PUBLIC_API_URL}/resume?locale=ko-KR&resume=${key}`)
      ).json();
      const index = document.careers.findLastIndex(career =>
        career.projects.some(project => project.fileRef),
      );
      const project = document.careers[index].projects.find(project => project.fileRef)!;
      await gotoWithRetry(page, `/ko-KR/readme?resume=${key}`);
      await waitForHistoryPaths(page, [key === "pe" ? "/readme" : `/readme?resume=${key}`]);
      await page
        .locator(`#career_${index}`)
        .getByRole("button", { name: ko.resume.viewDescription })
        .first()
        .click();
      await expect(page).toHaveURL(`/ko-KR/resume/${project.fileRef}?resume=${key}`);
      const back = page.getByRole("link", { name: ko.resume.backToResume });
      await expect(back).toHaveAttribute("href", `/ko-KR/readme?resume=${key}#career_${index}`);
      await back.click();
      await expect(page).toHaveURL(`/ko-KR/readme?resume=${key}#career_${index}`);
      await expect(page.locator(`#career_${index} > header`)).toBeInViewport();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    });
  }

  test.describe("README 화면 상태", () => {
    /** 소개를 펼치고, 한 회사를 접고, 경력기술서가 있는 프로젝트를 펼친 뒤 그 프로젝트까지 내려간다. */
    const prepareReadme = async (page: Page, document: ResumeDocument) => {
      const careerIndex = document.careers.findLastIndex(career =>
        career.projects.some(project => project.fileRef && project.title.trim()),
      );
      const projectIndex = document.careers[careerIndex].projects.findIndex(
        project => project.fileRef && project.title.trim(),
      );
      const project = document.careers[careerIndex].projects[projectIndex];
      const readme = page.getByTestId("resume-readme");
      const article = readme.locator(`#career_${careerIndex} article`).nth(projectIndex);
      const intro = readme.locator("button[aria-controls='introduction']");
      const otherCompany = readme.locator(
        `#career_${careerIndex === 0 ? 1 : 0} > header h2 button`,
      );
      const projectToggle = article.locator("header button[aria-controls]");

      await gotoWithRetry(page, "/ko-KR/readme");
      await waitForHistoryPaths(page, ["/readme"]);
      await intro.click();
      await otherCompany.click();
      await projectToggle.click();
      await projectToggle.evaluate(element => element.scrollIntoView({ block: "start" }));
      const scrollTop = await scrollContainer(page).evaluate(element => element.scrollTop);
      expect(scrollTop).toBeGreaterThan(0);

      return {
        detailPath: `/ko-KR/resume/${project.fileRef}?resume=pe`,
        openDetail: () => article.getByRole("button", { name: ko.resume.viewDescription }).click(),
        expectLeftView: async () => {
          await expect(intro).toHaveAttribute("aria-expanded", "true");
          await expect(otherCompany).toHaveAttribute("aria-expanded", "false");
          await expect(projectToggle).toHaveAttribute("aria-expanded", "true");
          await expect
            .poll(async () =>
              Math.abs(
                (await scrollContainer(page).evaluate(element => element.scrollTop)) - scrollTop,
              ),
            )
            .toBeLessThanOrEqual(2);
        },
        expectDefaultView: async () => {
          await expect(intro).toHaveAttribute("aria-expanded", "false");
          await expect(otherCompany).toHaveAttribute("aria-expanded", "true");
        },
      };
    };
    const readDocument = async (request: APIRequestContext): Promise<ResumeDocument> =>
      (await (await request.get(`${process.env.NEXT_PUBLIC_API_URL}/resume?locale=ko-KR`)).json())
        .data;

    test("경력기술서를 보고 Back·Forward해도 보던 위치와 펼침 상태로 돌아온다", async ({
      page,
      request,
    }) => {
      const readme = await prepareReadme(page, await readDocument(request));
      const backToResume = page.getByRole("link", { name: ko.resume.backToResume });

      await readme.openDetail();
      await expect(page).toHaveURL(readme.detailPath);
      await expect(backToResume).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL("/ko-KR/readme");
      await readme.expectLeftView();

      await page.goForward();
      await expect(backToResume).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL("/ko-KR/readme");
      await readme.expectLeftView();

      // 링크로 새로 연 README는 저장한 상태를 쓰지 않는다.
      await page.goForward();
      await backToResume.click();
      await expect(page).toHaveURL(/\/ko-KR\/readme\?resume=pe#career_\d+$/);
      await readme.expectDefaultView();
    });

    test("다른 문서를 받았다가 Back하면 복원하고 새로 고치면 처음 상태로 시작한다", async ({
      page,
      request,
    }) => {
      const readme = await prepareReadme(page, await readDocument(request));

      await gotoWithRetry(page, "/ko-KR/blog");
      await expect(page.getByTestId("resume-readme")).toHaveCount(0);
      await page.goBack();
      await expect(page).toHaveURL("/ko-KR/readme");
      await readme.expectLeftView();
      // 화면을 그대로 되살린 것이 아니라 문서를 다시 받아 복원한 것인지 확인한다.
      expect(
        await page.evaluate(() =>
          performance.getEntriesByType("navigation").map(entry => "type" in entry && entry.type),
        ),
      ).toEqual(["back_forward"]);

      await page.reload();
      await readme.expectDefaultView();
      await expect.poll(() => scrollContainer(page).evaluate(element => element.scrollTop)).toBe(0);
    });
  });

  test("일반 스크롤을 Back·Forward·앱 탭·전체 언어 이동에서 복원한다", async ({ page }) => {
    await gotoWithRetry(page, `/ko-KR${article}`);
    await expect(page.getByTestId("blog-outline")).toBeVisible();
    await scrollToProgress(page, 0.3);
    await openBlog(page, comparison);
    await scrollToProgress(page, 0.6);
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, 0.3);
    await page.goForward();
    await expect(page).toHaveURL(`/ko-KR${comparison}`);
    await expectProgress(page, 0.6);
    const rail = page.getByTestId("history-tab-rail");
    if (await rail.isVisible()) {
      await rail.locator(`[id="${article}"] > button`).first().click();
    } else {
      await page.goBack();
    }
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, 0.3);

    const mobileTrigger = page.getByTestId("sidebar-trigger-mobile");
    if (await mobileTrigger.isVisible()) await mobileTrigger.click();
    await page.getByRole("button", { name: ko.menu.language, exact: true }).click();
    await page.getByRole("menuitem", { name: ko.common.english, exact: true }).click();
    await expect(page).toHaveURL(`/en-US${article}`);
    await expect(page.getByRole("progressbar", { name: en.blog.detail.progress })).toBeVisible();
    await expectProgress(page, 0.3);
  });

  test("다이어그램이 있는 글은 여러 번 오가도 읽던 위치가 밀리지 않는다", async ({ page }) => {
    // 넓은 화면에서 탐색기를 열면 본문 폭이 달라져 같은 비율의 위치도 달라진다. 탭만으로 오가도록
    // 두 탭을 먼저 만든다. 탭 줄이 없는 휴대폰 폭에서는 탐색기가 본문을 덮기만 하므로 Back·Forward로 오간다.
    await gotoWithRetry(page, `/ko-KR${comparison}`);
    await waitForHistoryPaths(page, [comparison]);
    await gotoWithRetry(page, `/ko-KR${article}`);
    // 원문 코드가 그림으로 바뀌며 높이가 달라진다. 그림이 모두 그려진 뒤의 위치를 기준으로 삼는다.
    const diagrams = page.getByTestId("blog-post").locator("[role='img'] > svg[id^='mermaid-']");
    await expect(diagrams).toHaveCount(2);
    await scrollToProgress(page, 0.6);
    const readScrollTop = () => scrollContainer(page).evaluate(element => element.scrollTop);
    const scrollTop = await readScrollTop();
    const rail = page.getByTestId("history-tab-rail");
    const hasTabs = await rail.isVisible();
    const tab = (path: string) => rail.locator(`[id="${path}"] > button`).first();

    for (let round = 1; round <= 4; round += 1) {
      if (hasTabs) await tab(comparison).click();
      else if (round === 1) await openBlog(page, comparison);
      else await page.goForward();
      await expect(page).toHaveURL(`/ko-KR${comparison}`);
      await expect(page.getByTestId("benchmark-explorer")).toHaveAttribute("data-ready", "true");
      // 다시 연 글은 원문 코드를 거치지 않고 첫 화면부터 그림으로 그려야 높이가 달라지지 않는다.
      await page.evaluate(path => {
        const counts: number[] = [];
        (window as unknown as { diagramCountsPerFrame: number[] }).diagramCountsPerFrame = counts;
        const count = () => {
          const post = document.querySelector("[data-testid='blog-post']");
          if (post && window.location.pathname.endsWith(path)) {
            counts.push(post.querySelectorAll("[role='img'] > svg[id^='mermaid-']").length);
          }
          if (counts.length < 10) requestAnimationFrame(count);
        };
        requestAnimationFrame(count);
      }, article);
      if (hasTabs) await tab(article).click();
      else await page.goBack();
      await expect(page).toHaveURL(`/ko-KR${article}`);
      await expect(diagrams).toHaveCount(2);
      await expect
        .poll(() =>
          page.evaluate(
            () => (window as unknown as { diagramCountsPerFrame: number[] }).diagramCountsPerFrame,
          ),
        )
        .toEqual(Array.from({ length: 10 }, () => 2));
      await expect
        .poll(async () => Math.abs((await readScrollTop()) - scrollTop), {
          message: `${round}번째 복귀의 위치 오차(px)`,
        })
        .toBeLessThan(3);
    }
  });

  test("문서를 다시 받아 돌아와도 늦게 그려진 다이어그램이 읽던 위치를 밀지 않는다", async ({
    page,
  }) => {
    await gotoWithRetry(page, `/ko-KR${article}`);
    const diagrams = page.getByTestId("blog-post").locator("[role='img'] > svg[id^='mermaid-']");
    await expect(diagrams).toHaveCount(2);
    await scrollToProgress(page, 0.6);
    const readScrollTop = () => scrollContainer(page).evaluate(element => element.scrollTop);
    const scrollTop = await readScrollTop();

    for (let round = 1; round <= 3; round += 1) {
      await gotoWithRetry(page, "/ko-KR/blog/dashboard");
      await expect(page.getByTestId("blog-dashboard-title-search-input")).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(`/ko-KR${article}`);
      await expect(diagrams).toHaveCount(2);
      await expect
        .poll(async () => Math.abs((await readScrollTop()) - scrollTop), {
          message: `${round}번째 복귀의 위치 오차(px)`,
        })
        .toBeLessThan(3);
    }
  });

  test("목차 이동 후 Back하면 해시 없는 이력의 읽기 위치로 돌아간다", async ({
    page,
    isMobile,
  }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await gotoWithRetry(page, `/ko-KR${article}`);
    await scrollToProgress(page, 0.7);
    const outline = page.getByTestId("blog-outline");
    const summary = outline.locator("summary");
    if (await summary.isVisible()) await summary.click();
    const link = outline.locator("ol a").filter({ visible: true }).nth(1);
    await link.scrollIntoViewIfNeeded();
    const progressBeforeOutline = await readProgress(page);
    if (!isMobile) await expectProgress(page, 0.7);
    const fragment = (await link.getAttribute("href"))!;
    const target = page.locator(`[id="${decodeURIComponent(fragment.slice(1))}"]`);
    await link.click();
    await expect(page).toHaveURL(`/ko-KR${article}${fragment}`);
    await expect(target).toBeInViewport();
    expect(await readProgress(page)).toBeLessThan(0.65);
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, progressBeforeOutline);
    await page.goForward();
    await expect(page).toHaveURL(`/ko-KR${article}${fragment}`);
    await expect(target).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, progressBeforeOutline);
  });

  test("하단에서 맨 위로 이동한 뒤 Back하면 끝까지 읽은 위치로 복귀한다", async ({ page }) => {
    await gotoWithRetry(page, `/ko-KR${article}`);
    await scrollToProgress(page, 1);
    await page
      .getByTestId("blog-post")
      .locator("footer")
      .getByRole("link", { name: ko.blog.detail.backToTop, exact: true })
      .click();
    await expect(page).toHaveURL(`/ko-KR${article}#blog-post-top`);
    await expect(page.getByTestId("blog-post-header")).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, 1);
  });

  test("목차 이력에서 복귀한 뒤 더 읽으면 Forward·Back에서 최신 위치를 복원한다", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoWithRetry(page, `/ko-KR${article}`);
    await scrollToProgress(page, 0.3);
    const link = page.getByTestId("blog-outline-desktop").locator("ol a").nth(1);
    const fragment = (await link.getAttribute("href"))!;
    const target = page.locator(`[id="${decodeURIComponent(fragment.slice(1))}"]`);
    await link.click();
    await expect(page).toHaveURL(`/ko-KR${article}${fragment}`);
    await expect(target).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, 0.3);
    await scrollToProgress(page, 0.7);
    await page.goForward();
    await expect(page).toHaveURL(`/ko-KR${article}${fragment}`);
    await expect(target).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, 0.7);
  });

  test("명시한 hash가 저장 위치보다 우선하고 새 링크 진입은 맨 위에서 시작한다", async ({
    page,
  }) => {
    await gotoWithRetry(page, `/ko-KR${article}`);
    const outline = page.getByTestId("blog-outline");
    await expect(outline).toBeVisible();
    const fragment = (await outline.locator("ol a").nth(1).getAttribute("href"))!;
    await scrollToProgress(page, 0.7);
    await openBlog(page, comparison);
    await openBlog(page, article);
    await expectProgress(page, 0);
    await scrollToProgress(page, 0.7);
    await openBlog(page, comparison);
    await gotoWithRetry(page, `/ko-KR${article}${fragment}`);
    await expect(page.locator(`[id="${decodeURIComponent(fragment.slice(1))}"]`)).toBeInViewport();
    expect(await readProgress(page)).toBeLessThan(0.65);
  });

  test("해시가 있는 글에서 더 읽은 위치도 앱 탭 복귀 시 복원한다", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoWithRetry(page, `/ko-KR${article}`);
    const link = page.getByTestId("blog-outline-desktop").locator("ol a").nth(1);
    const fragment = (await link.getAttribute("href"))!;
    await link.click();
    await expect(page).toHaveURL(`/ko-KR${article}${fragment}`);
    await scrollToProgress(page, 0.7);
    await openBlog(page, comparison);
    await page
      .getByTestId("history-tab-rail")
      .locator(`[id="${article}"] > button`)
      .first()
      .click();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, 0.7);
  });

  test("문서와 variant별 위치를 분리하고 글이 아닌 페이지에서 Back해도 복원한다", async ({
    page,
  }) => {
    await gotoWithRetry(page, "/ko-KR/blog/dashboard");
    await waitForHistoryPaths(page, ["/blog/dashboard"]);
    await gotoWithRetry(page, `/ko-KR${article}?resume=pe`);
    await scrollToProgress(page, 0.3);
    await gotoWithRetry(page, `/ko-KR${article}?resume=fe`);
    await expectProgress(page, 0);
    await scrollToProgress(page, 0.6);
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}?resume=pe`);
    await expectProgress(page, 0.3);
    const rail = page.getByTestId("history-tab-rail");
    if (await rail.isVisible()) {
      await rail.locator('[id="/blog/dashboard"] > button').first().click();
    } else {
      await page.getByTestId("sidebar-trigger-mobile").click();
      const folder = page.getByRole("button", { name: "dev", exact: true });
      await folder.click();
      await folder
        .locator("../..")
        .getByRole("button", { name: ko.sidebar.more, exact: true })
        .click();
      await expect(page.getByRole("dialog")).toBeHidden();
    }
    await expect(page).toHaveURL(/\/blog\/dashboard/);
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}?resume=pe`);
    await expectProgress(page, 0.3);
  });

  for (const { name, path, query } of [
    { name: "블로그 홈", path: "/blog", query: "" },
    { name: "글 목록", path: "/blog/dashboard", query: "" },
    { name: "분류한 글 목록", path: "/blog/dashboard?category=journal", query: "" },
    { name: "검색한 글 목록", path: "/blog/dashboard", query: "기" },
  ]) {
    test(`${name}에서 글을 열었다가 Back하면 보던 위치로 돌아간다`, async ({ page }) => {
      await gotoWithRetry(page, `/ko-KR${path}`);
      const cards = page.getByRole("link").filter({ has: page.locator("article h5") });
      const input = page.getByTestId("blog-dashboard-title-search-input");
      // 분류는 주소를 읽은 뒤에 적용되므로 걸러진 목록이 나올 때까지 기다린다.
      if (path.includes("category=")) await expect(viewAllLink(page)).toBeVisible();
      if (query) {
        const allCount = await cards.count();
        await input.fill(query);
        await expect.poll(() => cards.count()).toBeLessThan(allCount);
        await input.press("Escape");
      }
      const count = await cards.count();
      const card = cards.nth(count - 1);
      await waitForReadingPosition(page);
      await card.scrollIntoViewIfNeeded();
      const readScrollTop = () => scrollContainer(page).evaluate(element => element.scrollTop);
      const scrollTop = await readScrollTop();
      expect(scrollTop).toBeGreaterThan(100);
      await card.click();
      await expect(page.getByTestId("blog-post")).toBeVisible();
      await expect.poll(readScrollTop).toBe(0);
      await page.goBack();
      await expect(page).toHaveURL(`/ko-KR${path}`);
      await expect(cards).toHaveCount(count);
      await expect.poll(async () => Math.abs((await readScrollTop()) - scrollTop)).toBeLessThan(5);
      await expect(card).toBeInViewport();
    });
  }

  test("글에서 분류 링크로 새로 연 목록은 맨 위에서 시작한다", async ({ page }) => {
    const path = "/ko-KR/blog/dashboard?category=journal";
    await gotoWithRetry(page, path);
    await expect(viewAllLink(page)).toBeVisible();
    const card = page
      .getByRole("link")
      .filter({ has: page.locator("article h5") })
      .last();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await page.getByTestId("blog-post").locator(`a[href="${path}"]`).first().click();
    await expect(page).toHaveURL(path);
    await expect(card).toBeAttached();
    await expect.poll(() => scrollContainer(page).evaluate(element => element.scrollTop)).toBe(0);
  });

  test("비교 도구의 조건과 행 수를 재방문에서 유지한다", async ({ page }) => {
    await gotoWithRetry(page, `/ko-KR${comparison}`);
    const explorer = page.getByTestId("benchmark-explorer");
    await expect(explorer).toHaveAttribute("data-ready", "true");
    await explorer.getByRole("button", { name: ko.blog.benchmark.join, exact: true }).click();
    await explorer
      .getByRole("slider", { name: ko.blog.benchmark.rangeLabel, exact: true })
      .fill("8");
    await openBlog(page, article);
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${comparison}`);
    await expect(explorer).toHaveAttribute("data-ready", "true");
    await expect(
      explorer.getByRole("button", { name: ko.blog.benchmark.join, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      explorer.getByRole("slider", { name: ko.blog.benchmark.rangeLabel, exact: true }),
    ).toHaveValue("8");
    await expect(page.getByTestId("benchmark-range-value")).toContainText("1,000,000");
    await openBlog(page, article);
    await gotoWithRetry(page, `/ko-KR${comparison}?utm_source=reading&utm_campaign=return`);
    await expect(explorer).toHaveAttribute("data-ready", "true");
    await expect(
      explorer.getByRole("button", { name: ko.blog.benchmark.join, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      explorer.getByRole("slider", { name: ko.blog.benchmark.rangeLabel, exact: true }),
    ).toHaveValue("8");
  });

  for (const storage of ["blocked", "corrupt"] as const) {
    test(`비교 조건 저장소가 ${storage}여도 기본값과 읽기 도구를 사용한다`, async ({ page }) => {
      const errors: Error[] = [];
      page.on("pageerror", error => errors.push(error));
      await page.addInitScript(
        ({ storage, comparison }) => {
          if (storage === "blocked") {
            Object.defineProperty(window, "sessionStorage", {
              get: () => {
                throw new Error("차단된 저장소");
              },
            });
          } else {
            sessionStorage.setItem(
              `vscoke-blog-benchmark:${comparison}`,
              JSON.stringify({ query: "join", rangeIndex: 99 }),
            );
          }
        },
        { storage, comparison },
      );
      await gotoWithRetry(page, `/ko-KR${comparison}`);
      const explorer = page.getByTestId("benchmark-explorer");
      await expect(explorer).toHaveAttribute("data-ready", "true");
      await expect(
        explorer.getByRole("button", { name: ko.blog.benchmark.group, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(
        explorer.getByRole("slider", { name: ko.blog.benchmark.rangeLabel, exact: true }),
      ).toHaveValue("6");
      await explorer.getByRole("button", { name: ko.blog.benchmark.join, exact: true }).click();
      await expect(
        explorer.getByRole("button", { name: ko.blog.benchmark.join, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await scrollToProgress(page, 0.3);
      expect(errors).toEqual([]);
    });
  }

  test("낮은 화면에서 복원한 뒤에도 내부 컨테이너 끝까지 스크롤한다", async ({
    page,
    browserName,
    isMobile,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await gotoWithRetry(page, `/ko-KR${article}`);
    await scrollToProgress(page, 0.3);
    await openBlog(page, comparison);
    await page.goBack();
    await expect(page).toHaveURL(`/ko-KR${article}`);
    await expectProgress(page, 0.3);
    if (browserName === "webkit" && isMobile) {
      // 모바일 WebKit은 Playwright의 mouse.wheel을 지원하지 않는다.
      await scrollToProgress(page, 1);
    } else {
      await scrollContainer(page).hover();
      await page.mouse.wheel(0, 100_000);
    }
    await expectProgress(page, 1);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByTestId("history-tab-rail")).toBeInViewport();
  });
});
