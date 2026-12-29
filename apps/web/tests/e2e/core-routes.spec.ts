import { expect, Locator, Page, test } from "@playwright/test";
import {
  escapeRegExp,
  expectPath,
  expectWordleKeyboardButtons,
  fetchResumeDocument,
  loadMessages,
  mockBeatJevAvailability,
  mockWordleWord,
  resolveLocaleAndMessages,
  resumeLocale,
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

const openQrDialogAndCopy = async (
  page: Page,
  scope: Page | Locator,
  qrLabel: string,
  copyLabel: string,
) => {
  const qrTrigger = scope
    .getByRole("button", { name: new RegExp(`^${escapeRegExp(qrLabel)}$`) })
    .first();
  await expect(qrTrigger).toBeVisible();
  await qrTrigger.click();

  const dialog = page
    .getByRole("dialog")
    .filter({
      has: page.getByRole("button", { name: new RegExp(`^${escapeRegExp(copyLabel)}$`) }),
    })
    .first();

  if (!(await dialog.isVisible().catch(() => false))) {
    await qrTrigger.evaluate(element => (element as HTMLButtonElement).click());
  }

  await expect(dialog).toBeVisible({ timeout: 10000 });
  await dialog
    .getByRole("button", { name: new RegExp(`^${escapeRegExp(copyLabel)}$`) })
    .first()
    .click();

  const closeButton = dialog.getByRole("button", { name: /close/i });
  if ((await closeButton.count()) > 0) {
    await closeButton.first().click();
  } else {
    await page.keyboard.press("Escape");
  }
  await expect(dialog).toBeHidden();
};

test.describe.configure({ mode: "serial" });

test.describe("코어 라우트 CTA 시나리오", () => {
  test("메뉴바 CTA 전체 동작", async ({ page }) => {
    const { locale, messages } = await resolveLocaleAndMessages(page);
    await visit(page, `/${locale}`);

    const menuBar = page.locator("#menubar");
    await expect(menuBar).toBeVisible();

    await menuBar.getByText(messages.menu.file, { exact: true }).click();
    await page
      .getByRole("menuitem", { name: new RegExp(`^${escapeRegExp(messages.menu.openProject)}$`) })
      .click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const visibleButtons = dialog.locator("button:visible");
    expect(await visibleButtons.count()).toBeGreaterThanOrEqual(8);

    const cancelButton = dialog
      .getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.menu.cancel)}$`) })
      .first();
    const openButton = dialog
      .getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.menu.open)}$`) })
      .first();

    await expect(openButton).toBeDisabled();
    await dialog.getByRole("button", { name: "Portfolio" }).first().click();
    await dialog.getByRole("button", { name: "VSCOKE" }).first().click();
    await expect(openButton).toBeEnabled();
    await dialog.getByRole("button", { name: messages.Game.pokeLoungeTitle }).first().click();
    await expect(
      dialog.getByText(`https://poke-lounge.icecoke.kr/${locale}/game/poke-lounge`, {
        exact: true,
      }),
    ).toBeVisible();
    await cancelButton.click();
    await expect(dialog).toBeHidden();

    await menuBar.getByText(messages.menu.language, { exact: true }).click();
    for (const supportedLocale of SUPPORTED_LOCALES) {
      const localeMessages = loadMessages(supportedLocale);
      await expect(
        page.getByRole("menuitem", {
          name: localeMessages.common[LANGUAGE_LABEL_KEYS[supportedLocale]],
        }),
      ).toBeVisible();
    }
    await page.keyboard.press("Escape");

    await menuBar.getByText(messages.menu.help, { exact: true }).click({ force: true });
    await expect(
      page.getByRole("menuitem", { name: new RegExp(escapeRegExp(messages.menu.preparing)) }),
    ).toBeVisible();
  });

  test("프로젝트 선택창은 펼친 폴더의 선택만 열고 닫으면 선택을 지운다", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const { locale, messages } = await resolveLocaleAndMessages(page);
    await visit(page, `/${locale}`);
    await page.evaluate(() => {
      window.open = url => {
        document.documentElement.dataset.openedProject = String(url);
        return null;
      };
    });

    const dialog = page.getByRole("dialog", { name: messages.menu.openProject });
    const button = (name: string) => dialog.getByRole("button", { name, exact: true });
    const open = button(messages.menu.open);
    const showDialog = async () => {
      await page.locator("#menubar").getByRole("button", { name: messages.menu.file }).click();
      await page.getByRole("menuitem", { name: messages.menu.openProject }).click();
      await expect(open).toBeDisabled();
    };

    await showDialog();
    await button("Portfolio").click();
    await button("VSCOKE").click();
    await expect(open).toBeEnabled();
    await button("Users").click();
    await expect(button("Test")).toBeVisible();
    await expect(open).toBeDisabled();
    await expect(button("Test")).toHaveAttribute("aria-pressed", "false");

    await button("Test").click();
    await expect(button("Test")).toHaveAttribute("aria-pressed", "true");
    await button("Portfolio").click();
    await expect(open).toBeDisabled();
    await expect(button("VSCOKE")).toHaveAttribute("aria-pressed", "false");
    await button("VSCOKE").click();
    await button("Portfolio").click();
    await expect(open).toBeDisabled();

    await button("Portfolio").click();
    await button("VSCOKE").click();
    await button(messages.menu.cancel).click();
    await expect(dialog).toBeHidden();
    await showDialog();
    await button("Portfolio").click();
    await button(messages.Game.pokeLoungeTitle).click();
    await expect(button(messages.Game.pokeLoungeTitle)).toHaveAttribute("aria-pressed", "true");
    await open.click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute(
      "data-opened-project",
      `https://poke-lounge.icecoke.kr/${locale}/game/poke-lounge`,
    );
  });

  test("홈 채팅·안내·탐색 CTA 경로 검증", async ({ page }) => {
    const { locale, messages } = await resolveLocaleAndMessages(page);
    await visit(page, `/${locale}`);
    const copy = messages.home.mainChat;
    await expect(
      page.getByRole("heading", { name: copy.workspaceTitle, exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: copy.title, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: copy.guideTitle, exact: true })).toBeVisible();
    const question = page.getByRole("textbox", { name: copy.placeholder });
    await expect(question).toBeEnabled();
    await expect(page.getByRole("button", { name: copy.send, exact: true })).toBeDisabled();
    const navigation = page.getByRole("navigation", { name: copy.navigationLabel });
    await expect(navigation.getByRole("button")).toHaveCount(3);
    const destinations = [
      { title: copy.navigation.readme, path: "/readme" },
      { title: copy.navigation.game, path: "/game" },
      { title: copy.navigation.blog, path: "/blog/dashboard" },
    ];
    for (const destination of destinations) {
      await navigation.getByRole("button", { name: destination.title, exact: true }).click();
      await expectPath(
        page,
        new RegExp(`^/${escapeRegExp(locale)}${escapeRegExp(destination.path)}$`),
      );
      await visit(page, `/${locale}`);
    }
  });

  test("사이드바 CTA 전체 동작", async ({ page }) => {
    const { locale, messages } = await resolveLocaleAndMessages(page);
    await visit(page, `/${locale}`);

    const explorerButton = page
      .getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.sidebar.explorer)}$`) })
      .first();
    const searchButton = page
      .getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.sidebar.search)}$`) })
      .first();

    await expect(explorerButton).toBeVisible();
    await expect(searchButton).toBeVisible();

    await explorerButton.click();
    await expect(page.locator("[data-slot='sidebar-content']")).toBeVisible();

    const sidebarContent = page.locator("[data-slot='sidebar-content']").first();
    await sidebarContent.getByText("README.md", { exact: true }).click();
    await expectPath(page, new RegExp(`^/${escapeRegExp(locale)}/readme$`));

    await visit(page, `/${locale}`);
    await explorerButton.click();
    await sidebarContent.getByText("package.json", { exact: true }).click();
    await expectPath(page, new RegExp(`^/${escapeRegExp(locale)}/package$`));

    await visit(page, `/${locale}`);
    await searchButton.click();

    const searchInput = page.getByTestId("blog-dashboard-search-input");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("game");

    const searchResultButtons = page.locator("[data-slot='sidebar-content'] li > button");
    await expect(searchResultButtons.first()).toBeVisible();

    const beforePath = new URL(page.url()).pathname;
    await searchResultButtons.first().click();
    await expect.poll(() => new URL(page.url()).pathname).not.toBe(beforePath);
  });

  test("README/Resume CTA 전체 동작", async ({ page }) => {
    const locale = resumeLocale;
    const messages = loadMessages(locale);
    const localeRegex = escapeRegExp(locale);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            document.body.dataset.copied = value;
          },
        },
      });
    });
    await visit(page, `/${locale}/readme`);

    await expect(
      page.getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.Share.share)}$`) }),
    ).toBeVisible();
    await openQrDialogAndCopy(page, page, messages.Share.qr, messages.Share.copyLink);

    await page.getByRole("button", { name: messages.readmePage.contact }).click();
    const contact = page.getByRole("dialog");
    await expect(contact.locator('a[href^="mailto:"]')).toBeVisible();
    await expect(contact.locator('a[href^="tel:"]')).toBeVisible();
    await contact.getByRole("button", { name: messages.profile.copyPhone }).click();
    const phone = await contact.locator('a[href^="tel:"]').getAttribute("href");
    await expect(page.locator("body")).toHaveAttribute("data-copied", phone!.slice(4));
    await page.keyboard.press("Escape");
    await expect(contact).toBeHidden();
    await expect(page.locator('a[href="https://github.com/icecokel"]')).toBeVisible();
    const { links } = await fetchResumeDocument(page.request);
    await expect(page.locator(`a[href="${links[2]}"]`)).toBeVisible();

    const resumeCta = page.getByRole("button", {
      name: new RegExp(`^${escapeRegExp(messages.resume.viewDescription)}$`),
    });
    expect(await resumeCta.count()).toBeGreaterThan(0);

    await resumeCta.first().click();
    await expectPath(page, new RegExp(`^/${localeRegex}/resume/[^/]+$`));

    await expect(
      page.getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.Share.share)}$`) }),
    ).toBeVisible();
    await openQrDialogAndCopy(page, page, messages.Share.qr, messages.Share.copyLink);

    await page
      .getByRole("link", { name: new RegExp(escapeRegExp(messages.resume.backToResume)) })
      .first()
      .click();
    await expectPath(page, new RegExp(`^/${localeRegex}/readme$`));
  });

  test("개인 과제 상세에서 이력서로 돌아온다", async ({ page }) => {
    const locale = resumeLocale;
    const messages = loadMessages(locale);
    const localeRegex = escapeRegExp(locale);
    await visit(page, `/${locale}/readme`);
    const personalProject = page.getByRole("region", {
      name: messages.resume.personalProjects.title,
    });
    await personalProject
      .getByRole("link", { name: messages.resume.personalProjects.viewDescription })
      .click();
    await expectPath(page, new RegExp(`^/${localeRegex}/resume/worxphere-recruitment-board$`));
    await expect(page.locator("article.prose")).toBeVisible();
    await page.getByRole("link", { name: messages.resume.backToResume }).click();
    await expectPath(page, new RegExp(`^/${localeRegex}/readme$`));
  });

  test("블로그 CTA 전체 동작", async ({ page }) => {
    const { locale, messages } = await resolveLocaleAndMessages(page);
    const localeRegex = escapeRegExp(locale);
    await visit(page, `/${locale}/blog`);

    await expect(
      page.getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.Share.share)}$`) }),
    ).toBeVisible();
    await openQrDialogAndCopy(page, page, messages.Share.qr, messages.Share.copyLink);

    const postLinks = page.locator(`a[href^='/${locale}/blog/']`);
    const postLinkCount = await postLinks.count();
    expect(postLinkCount).toBeGreaterThan(5);

    for (let index = 0; index < postLinkCount; index += 1) {
      const href = await postLinks.nth(index).getAttribute("href");
      expect(href).toMatch(new RegExp(`^/${localeRegex}/blog/.+`));
    }

    await postLinks.first().click();
    await expectPath(page, new RegExp(`^/${localeRegex}/blog/.+`));

    await expect(
      page.getByRole("link", { name: new RegExp(escapeRegExp(messages.blog.backToList)) }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.Share.share)}$`) }),
    ).toBeVisible();
    await openQrDialogAndCopy(page, page, messages.Share.qr, messages.Share.copyLink);

    const copyCodeButton = page.getByRole("button", { name: /copy code/i });
    if ((await copyCodeButton.count()) > 0) {
      await copyCodeButton.first().click();
    }

    await page
      .getByRole("link", { name: new RegExp(escapeRegExp(messages.blog.backToList)) })
      .first()
      .click();
    await expectPath(page, new RegExp(`^/${localeRegex}/blog/dashboard$`));
  });

  test("공유 카드는 화면과 언어에 맞는 같은 이미지와 문구를 OG와 X에 노출한다", async ({
    request,
  }) => {
    test.setTimeout(120_000);
    for (const locale of SUPPORTED_LOCALES) {
      for (const [path, card] of [
        ["", "home"],
        ["/game", "arcade"],
        ["/game/sky-drop", "sky-drop"],
        ["/blog/dev/postgresql-clickhouse-comparison", "postgresql-clickhouse"],
        ["/readme?resume=pe", "resume"],
        ["/readme?resume=fe", "resume-fe"],
      ]) {
        const route = `/${locale}${path}`;
        const response = await request.get(route);
        expect(response.status(), route).toBe(200);
        const html = await response.text();
        const tag = (name: string) =>
          html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`))?.[1];
        const imagePath = `/og/${locale.toLowerCase()}/${card}.png`;
        expect(tag("og:locale")).toBe(locale.replace("-", "_"));
        expect(tag("og:url")).toBe(`https://vscoke.icecoke.kr${route}`);
        expect(tag("og:image")).toBe(`https://vscoke.icecoke.kr${imagePath}`);
        for (const key of ["title", "description", "image"]) {
          expect(tag(`og:${key}`)).toBeTruthy();
          expect(tag(`twitter:${key}`)).toEqual(tag(`og:${key}`));
        }
        const image = await request.get(imagePath);
        expect(image.headers()["content-type"]).toBe("image/png");
        if (locale === "ko-KR" && card === "resume") {
          expect(tag("og:title")).toBe("비즈니스 가치를 만들고, 팀의 고통을 줄이는 개발자");
          expect(tag("og:description")).toContain("사용자와 팀의 다음 작업");
        }
      }
    }
  });

  test("공유 카드 주소에서 검색어를 빼고 전용 카드가 없는 화면도 자기 주소를 쓴다", async ({
    request,
  }) => {
    for (const [path, image] of [
      ["/hobby/recipes?q=private&recipe=unknown", "/og/ko-kr/home.png"],
      ["/blog/dashboard", "/og.png"],
    ]) {
      const html = await (await request.get(`/ko-KR${path}`)).text();
      expect(html).toContain(
        `property="og:url" content="https://vscoke.icecoke.kr/ko-KR${path.split("?")[0]}"`,
      );
      expect(html).toContain(`property="og:image" content="https://vscoke.icecoke.kr${image}"`);
    }
  });

  test("블로그 대시보드 CTA 전체 동작", async ({ page }) => {
    const { locale } = await resolveLocaleAndMessages(page);
    await visit(page, `/${locale}/blog/dashboard`);

    const searchInput = page.getByTestId("blog-dashboard-title-search-input");
    await expect(searchInput).toBeVisible();

    const allCards = page.locator("article");
    const allCardCount = await allCards.count();
    expect(allCardCount).toBeGreaterThan(5);

    const firstTitle = (await allCards.first().locator("h5").textContent())?.trim();
    expect(firstTitle).toBeTruthy();

    await searchInput.fill(firstTitle!);
    await expect(page.getByText(firstTitle!)).toBeVisible();

    const suggestionItems = searchInput.locator("xpath=ancestor::div[1]/ul/li");
    await expect(suggestionItems.first()).toBeVisible();

    const pickedSuggestion = (await suggestionItems.first().innerText()).trim();
    await suggestionItems.first().click();
    await expect(searchInput).toHaveValue(pickedSuggestion);

    const filteredCount = await allCards.count();
    expect(filteredCount).toBeGreaterThan(0);
    expect(filteredCount).toBeLessThanOrEqual(allCardCount);

    await searchInput.fill("");
    await expect(suggestionItems).toBeHidden();
    await expect(allCards).toHaveCount(allCardCount);
  });

  test("게임 섹션 CTA 전체 동작", async ({ page }) => {
    await mockBeatJevAvailability(page);
    await mockWordleWord(page);
    const { locale, messages } = await resolveLocaleAndMessages(page);
    const localeRegex = escapeRegExp(locale);
    await visit(page, `/${locale}/game`);

    const gameCenter = page.locator("main.bg-slate-900");
    const skyDropName = new RegExp(escapeRegExp(messages.Game.skyDrop.title));

    await expect(
      gameCenter.getByRole("heading", { name: messages.home.cards.gameTitle }),
    ).toBeVisible();
    await expect(
      gameCenter.getByRole("button", {
        name: new RegExp(escapeRegExp(messages.Game.arcadeBasketball.title)),
      }),
    ).toBeVisible();
    await expect(
      gameCenter.getByRole("link", {
        name: new RegExp(escapeRegExp(messages.Game.pokeLoungeTitle)),
      }),
    ).toHaveAttribute("href", `https://poke-lounge.icecoke.kr/${locale}/game/poke-lounge`);
    const pokeLoungeRedirect = await page.request.get(`/${locale}/game/poke-lounge`, {
      maxRedirects: 0,
    });
    expect(pokeLoungeRedirect.status()).toBe(308);
    expect(pokeLoungeRedirect.headers().location).toBe(
      `https://poke-lounge.icecoke.kr/${locale}/game/poke-lounge`,
    );
    await expect(gameCenter).toHaveCSS("padding-bottom", "100px");
    await expect(gameCenter.getByRole("button").first()).toHaveAccessibleName(skyDropName);

    await expect(gameCenter.getByRole("button", { name: skyDropName })).toBeVisible();
    await expect(
      page.getByRole("button", { name: new RegExp(escapeRegExp(messages.Game.wordleTitle)) }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: new RegExp(escapeRegExp(messages.Game.beatJev.title)) }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /doom|둠/i })).toHaveCount(0);

    await gameCenter.getByRole("button", { name: skyDropName }).click();
    const skyDropStart = page.getByTestId("game-start-button");
    const skyDropExit = page.getByTestId("game-exit-button");
    await expect(skyDropStart).toBeVisible({ timeout: 30000 });
    await expectPath(page, new RegExp(`^/${localeRegex}/game/sky-drop$`), 30000);
    await expect(page.getByRole("heading", { name: messages.Game.skyDrop.title })).toBeVisible();
    await expect(skyDropExit).toBeVisible();
    await skyDropExit.click();
    await expectPath(page, new RegExp(`^/${localeRegex}/game$`), 30000);

    await visit(page, `/${locale}/game`);
    await page
      .getByRole("button", { name: new RegExp(escapeRegExp(messages.Game.wordleTitle)) })
      .click();
    await expectPath(page, new RegExp(`^/${localeRegex}/game/wordle$`), 30000);
    await expect(page.getByRole("heading", { name: messages.Game.wordleTitle })).toBeVisible();

    await expect(
      page.getByRole("button", { name: new RegExp(`^${escapeRegExp(messages.Share.share)}$`) }),
    ).toBeVisible();
    await expect(page.getByTestId("wordle-header-restart")).toBeVisible();

    const keyboardButtons = page.locator("footer button");
    await expectWordleKeyboardButtons(page);
    await keyboardButtons.nth(10).click();
    await keyboardButtons.nth(19).click();
    await keyboardButtons.nth(27).click();
  });
});
