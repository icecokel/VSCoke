import { expect, test } from "@playwright/test";
import messages from "../../messages/ko-KR.json";
import englishMessages from "../../messages/en-US.json";
import japaneseMessages from "../../messages/ja-JP.json";
import type { ResumeDocument } from "@/services/resume-service";
import { gotoWithRetry, waitForHistoryPaths } from "./test-helpers";

const apiUrl = process.env.NEXT_PUBLIC_API_URL;

for (const key of ["empty-title", "empty-name", "empty-headings"]) {
  test(`${key} 빈 제목 fixture도 문서 제목과 연속된 계층을 유지한다`, async ({ page, request }) => {
    test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
    const { data: document }: { data: ResumeDocument } = await (
      await request.get(`${apiUrl}/resume?locale=ko-KR&resume=${key}`)
    ).json();
    for (const path of ["readme", "resume/preview"]) {
      await gotoWithRetry(page, `/ko-KR/${path}?resume=${key}`);
      const content =
        path === "readme" ? page.getByRole("main") : page.getByTestId("resume-preview-document");
      if (path === "readme" && document.careers.some(career => career.projects.length)) {
        await content.getByRole("button", { name: messages.readmePage.expand }).click();
      }
      const documentTitle =
        path === "readme"
          ? document.title.trim() || document.name.trim()
          : document.name.trim() || document.title.trim();
      await expect.soft(content.locator("h1")).toHaveCount(1);
      await expect
        .soft(content.locator("h1"))
        .toHaveText(documentTitle || messages.resumePreview.documentType);
      const headings = await content.getByRole("heading").evaluateAll(elements =>
        elements.map(element => ({
          level: Number(element.tagName.slice(1)),
          text: element.textContent?.trim() ?? "",
        })),
      );
      expect.soft(headings.filter(heading => !heading.text)).toEqual([]);
      for (let index = 1; index < headings.length; index += 1) {
        expect
          .soft(headings[index].level, headings[index].text)
          .toBeLessThanOrEqual(headings[index - 1].level + 1);
      }
      for (const [index, career] of document.careers.entries()) {
        const section =
          path === "readme"
            ? content.locator(`#career_${index}`)
            : content.locator(".resume-preview-career").nth(index);
        const project = career.projects[0];
        const companyLevel = path === "readme" ? 2 : 3;
        const projectLevel = companyLevel + (career.company.trim() ? 1 : 0);
        const descriptionLevel = projectLevel + (project.title.trim() ? 1 : 0);
        const careerHeadings = await section.getByRole("heading").evaluateAll(elements =>
          elements.map(element => ({
            level: Number(element.tagName.slice(1)),
            text: element.textContent?.trim() ?? "",
          })),
        );
        expect
          .soft(careerHeadings)
          .toEqual([
            ...(career.company.trim() ? [{ level: companyLevel, text: career.company }] : []),
            ...(project.title.trim() ? [{ level: projectLevel, text: project.title }] : []),
            { level: descriptionLevel, text: "Synthetic subtitle" },
          ]);
        for (const description of project.descriptions) {
          await expect(section.getByText(description.detail!, { exact: true })).toBeVisible();
        }
      }
    }
  });
}

for (const key of ["pe", "fe"]) {
  test(`${key} 이력서 제목 계층은 비어 있거나 단계를 건너뛰지 않는다`, async ({
    page,
    request,
  }) => {
    const { data: document }: { data: ResumeDocument } = await (
      await request.get(`${apiUrl}/resume?locale=ko-KR&resume=${key}`)
    ).json();
    const query = key === "pe" ? "" : `?resume=${key}`;
    for (const path of ["readme", "resume/preview"]) {
      await gotoWithRetry(page, `/ko-KR/${path}${query}`);
      const content =
        path === "readme" ? page.getByRole("main") : page.getByTestId("resume-preview-document");
      await expect(content.locator("h1")).toHaveCount(1);
      await expect(content.locator("h1")).toHaveText(
        path === "readme" ? document.title : document.name,
      );
      const headings = await content.locator("h1, h2, h3, h4, h5, h6").evaluateAll(elements =>
        elements.map(element => ({
          level: Number(element.tagName.slice(1)),
          text: element.textContent?.trim() ?? "",
        })),
      );
      expect(headings.filter(heading => !heading.text)).toEqual([]);
      for (let index = 1; index < headings.length; index += 1) {
        expect(headings[index].level, headings[index].text).toBeLessThanOrEqual(
          headings[index - 1].level + 1,
        );
      }
      const companyLevel = path === "readme" ? 2 : 3;
      for (const [index, career] of document.careers.entries()) {
        const section =
          path === "readme"
            ? content.locator(`#career_${index}`)
            : content.locator(".resume-preview-career").nth(index);
        const careerHeadings = await section
          .locator("h1, h2, h3, h4, h5, h6")
          .evaluateAll(elements =>
            elements.map(element => ({
              level: Number(element.tagName.slice(1)),
              text: element.textContent?.trim() ?? "",
            })),
          );
        expect(careerHeadings).toEqual([
          { level: companyLevel, text: career.company },
          ...career.projects.flatMap(project => [
            { level: companyLevel + 1, text: project.title },
            ...project.descriptions
              .filter(description => description.subtitle.trim())
              .map(description => ({
                level: companyLevel + 2,
                text: description.subtitle.trim(),
              })),
          ]),
        ]);
      }
    }
  });
}

for (const [locale, localeMessages] of [
  ["ko-KR", messages],
  ["en-US", englishMessages],
  ["ja-JP", japaneseMessages],
] as const) {
  test(`${locale} 공통 경력 상세는 한국어 본문 언어와 선택 문서 복귀를 유지한다`, async ({
    page,
    request,
  }) => {
    for (const key of ["pe", "fe"]) {
      const { data: document }: { data: ResumeDocument } = await (
        await request.get(`${apiUrl}/resume?locale=ko-KR&resume=${key}`)
      ).json();
      const careerIndex = document.careers.findIndex(career =>
        career.projects.some(project => project.fileRef),
      );
      const project = document.careers[careerIndex].projects.find(project => project.fileRef)!;
      const { data: detail } = await (
        await request.get(`${apiUrl}/resume/details/${project.fileRef}`)
      ).json();
      await gotoWithRetry(page, `/${locale}/resume/${detail.slug}?resume=${key}`);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { name: detail.title, exact: true })).toHaveAttribute(
        "lang",
        "ko-KR",
      );
      await expect(page.locator("article.prose")).toHaveAttribute("lang", "ko-KR");
      const notice = page.getByTestId("resume-detail-language-notice");
      if (locale === "ko-KR") await expect(notice).toHaveCount(0);
      else await expect(notice).toHaveText(localeMessages.resumeDetail.languageNotice);
      const jsonLd = JSON.parse(
        (await page.locator('script[type="application/ld+json"]').textContent())!,
      );
      expect(jsonLd.inLanguage).toBe("ko-KR");
      const back = page.getByRole("link", {
        name:
          locale === "ko-KR"
            ? localeMessages.resume.backToResume
            : localeMessages.resumeLocaleUnavailable.openDefaultLocale,
      });
      const returnPath = `/ko-KR/readme?resume=${key}#career_${careerIndex}`;
      await expect(back).toHaveAttribute("href", returnPath);
      await back.click();
      await expect(page).toHaveURL(returnPath);
      await expect(page.locator(`#career_${careerIndex} > header`)).toBeInViewport();
    }
  });
}

for (const viewport of [
  { name: "desktop", width: 1440, height: 900, isMobile: false },
  { name: "mobile", width: 390, height: 844, isMobile: true },
]) {
  test.describe(`경력 fragment 복원 ${viewport.name}`, () => {
    test.use({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile,
      hasTouch: viewport.isMobile,
    });

    test("직접 진입과 새로고침에서 경력을 내부 스크롤 영역에 복원한다", async ({ page }) => {
      await gotoWithRetry(page, "/ko-KR/readme?resume=pe#career_1");
      const target = page.locator("#career_1");
      const container = page.locator("#main-scroll-container");
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (attempt > 0) await page.reload();
        await expect(target).toBeAttached();
        await expect(target.locator("article h3 button").first()).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        await expect
          .poll(async () => {
            const [targetBox, containerBox] = await Promise.all([
              target.boundingBox(),
              container.boundingBox(),
            ]);
            return targetBox!.y - containerBox!.y;
          })
          .toBeGreaterThanOrEqual(-1);
        await expect
          .poll(async () => {
            const [targetBox, containerBox] = await Promise.all([
              target.boundingBox(),
              container.boundingBox(),
            ]);
            return targetBox!.y - containerBox!.y;
          })
          .toBeLessThanOrEqual(32);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
        if (viewport.isMobile) {
          await expect(page.getByTestId("sidebar-trigger-mobile")).toBeVisible();
        } else {
          await expect(page.locator("#menubar")).toBeInViewport();
          await expect(page.getByTestId("history-tab-rail")).toBeInViewport();
        }
      }
    });

    test("잘못된 인코딩과 존재하지 않는 경력 hash는 무시한다", async ({ page }) => {
      const errors: Error[] = [];
      page.on("pageerror", error => errors.push(error));
      await gotoWithRetry(page, "/ko-KR/readme?resume=pe");
      // Next는 시작할 때 처음 주소를 다시 써서, 그 전에 바꾼 해시는 사라진다.
      await waitForHistoryPaths(page, ["/readme"]);
      for (const hash of ["%E0%A4%A", "career_999"]) {
        await page.locator("#main-scroll-container").evaluate(element => {
          element.scrollTop = 400;
        });
        await page.goto(`/ko-KR/readme?resume=pe#${hash}`);
        await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#${hash}`);
        await expect(page.locator("#career_0")).toBeAttached();
        await expect
          .poll(() => page.locator("#main-scroll-container").evaluate(element => element.scrollTop))
          .toBe(0);
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      }
      expect(errors).toEqual([]);
    });

    if (!viewport.isMobile) {
      test("경력 목차는 문서 query와 탭을 유지하며 뒤로·앞으로 이동한다", async ({ page }) => {
        await gotoWithRetry(page, "/ko-KR/readme?resume=fe");
        const rail = page.getByTestId("history-tab-rail");
        await expect(rail.locator("button[aria-current='page']")).toHaveCount(1);
        const tabCount = await rail.locator("div[id]").count();
        await page.locator('a[href="#career_1"]').click();
        await expect(page).toHaveURL(/\/readme\?resume=fe#career_1$/);
        await page.locator('a[href="#career_2"]').click();
        await expect(page).toHaveURL(/\/readme\?resume=fe#career_2$/);
        await page.goBack();
        await expect(page).toHaveURL(/\/readme\?resume=fe#career_1$/);
        await expect(page.locator("#career_1")).toBeInViewport();
        await page.goForward();
        await expect(page).toHaveURL(/\/readme\?resume=fe#career_2$/);
        await expect(page.locator("#career_2")).toBeInViewport();
        await expect(rail.locator("div[id]")).toHaveCount(tabCount);
        await expect(page.locator("#menubar")).toBeInViewport();
        await expect(rail).toBeInViewport();
      });
    }
  });
}

test.describe("이력서 조회", () => {
  test("업무 설명의 백틱은 기호 대신 코드로 표시한다", async ({ page }) => {
    test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
    for (const path of ["readme", "resume/preview"]) {
      await gotoWithRetry(page, `/ko-KR/${path}?resume=inline-code`);
      if (path === "readme") {
        await page.getByRole("button", { name: messages.readmePage.expand, exact: true }).click();
      }
      const task = page.locator("#main-scroll-container li").filter({ hasText: "Group with" });
      await expect(task).toHaveText("Group with Promise.all.");
      await expect(task.locator("code")).toHaveText("Promise.all");
    }
  });

  test("마지막 링크와 문서 하단 질문창이 겹치지 않는다", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoWithRetry(page, "/ko-KR/readme");
    const scroll = page.locator("#main-scroll-container");
    await scroll.evaluate(element => {
      element.scrollTop = element.scrollHeight;
    });
    const content = page.getByTestId("resume-rag-chat-composer");
    const lastLink = page.locator('a[target="_blank"]').last();
    const [linkBox, panelBox] = await Promise.all([lastLink.boundingBox(), content.boundingBox()]);
    expect(linkBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    expect(linkBox!.y + linkBox!.height).toBeLessThan(panelBox!.y);
  });
  test("질문 버튼으로 본문 입력창에 이동하고 안내가 잘리지 않는다", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoWithRetry(page, "/ko-KR/readme");
    const input = page.getByTestId("resume-rag-chat-composer").getByRole("textbox");
    await page.getByTestId("resume-rag-chat-trigger").click();
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport();
    await expect(input).toHaveValue("");
    const { scrollHeight, clientHeight } = await input.evaluate(element => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(scrollHeight).toBeLessThanOrEqual(clientHeight);
  });
  test("이력서와 검색 색인을 조회한다", async ({ page, request }) => {
    const response = await request.get(`${apiUrl}/resume?locale=ko-KR`);
    expect(response.ok()).toBeTruthy();
    const { data } = await response.json();

    await gotoWithRetry(page, "/ko-KR/readme");
    await expect(page.getByRole("heading", { name: data.title, exact: true })).toBeVisible();

    const search = await request.get("/api/resume-search-index?locale=ko-KR");
    expect(search.ok()).toBeTruthy();
    const index = await search.json();
    expect(
      index.data.find((item: { id: string }) => item.id === "profile:readme").description,
    ).toContain(data.name);
    expect(
      index.data.some(
        (item: { path: string }) =>
          item.path === `/resume/${data.personalProjects[0].fileRef}?resume=pe`,
      ),
    ).toBeTruthy();
  });

  test("미리보기, 상세, 없는 상세와 사이트맵을 조회한다", async ({ page, request }) => {
    const document = await (await request.get(`${apiUrl}/resume?locale=ko-KR`)).json();
    const slugs = [
      ...new Set(
        document.data.careers.flatMap((career: { projects: { fileRef?: string }[] }) =>
          career.projects.flatMap(project => (project.fileRef ? [project.fileRef] : [])),
        ),
      ),
    ];
    const response = await request.get(`${apiUrl}/resume/details/${slugs[0]}`);
    expect(response.ok()).toBeTruthy();
    const { data } = await response.json();

    await gotoWithRetry(page, "/ko-KR/resume/preview");
    await expect(page.getByTestId("resume-preview-document")).toBeVisible();
    await expect(page.getByTestId("resume-preview-career-detail-document")).toHaveCount(
      slugs.length,
    );
    await gotoWithRetry(page, `/ko-KR/resume/${data.slug}`);
    await expect(page.getByRole("heading", { name: data.title })).toBeVisible();
    await expect(page.locator("article.prose")).toBeVisible();

    const missing = await page.goto("/ko-KR/resume/nonexistent-resume-detail");
    expect(missing?.status()).toBe(404);

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBeTruthy();
    const sitemapXml = await sitemap.text();
    expect(sitemapXml).toContain(`/ja-JP/resume/${data.slug}<`);
    expect(sitemapXml.match(/\/[a-z]{2}-[A-Z]{2}\/readme</g)).toEqual(["/ko-KR/readme<"]);
    for (const path of ["/readme", "/resume/preview"]) {
      expect((await request.get(`/ko-KR${path}`)).headers().link ?? "").not.toContain("hreflang");
    }
    expect((await request.get(`/ko-KR/resume/${data.slug}`)).headers().link).toContain(
      'hreflang="ja-JP"',
    );
  });
});

test("선택 문서의 metadata·상세 복귀·미리보기와 다른 언어의 안내가 같은 key를 유지한다", async ({
  page,
  request,
}) => {
  const { data }: { data: ResumeDocument } = await (
    await request.get(`${apiUrl}/resume?locale=ko-KR&resume=fe`)
  ).json();
  await gotoWithRetry(page, "/ko-KR/readme?resume=fe");
  await expect(page.getByRole("heading", { name: data.title, exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: messages.resume.personalProjects.title }),
  ).toHaveCount(data.personalProjects.length > 0 ? 1 : 0);
  await expect(page).toHaveTitle(data.title);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/ko-KR\/readme\?resume=fe$/,
  );
  await expect(
    page.getByRole("link", { name: messages.resumePreview.openPreview }),
  ).toHaveAttribute("href", "/ko-KR/resume/preview?resume=fe");
  const careerIndex = data.careers.findIndex(career =>
    career.projects.some(project => project.fileRef),
  );
  const fileRef = data.careers[careerIndex].projects.find(project => project.fileRef)!.fileRef;
  await gotoWithRetry(page, `/ko-KR/resume/${fileRef}?resume=fe`);
  await expect(page.getByRole("link", { name: messages.resume.backToResume })).toHaveAttribute(
    "href",
    `/ko-KR/readme?resume=fe#career_${careerIndex}`,
  );
  await gotoWithRetry(page, "/ko-KR/resume/preview?resume=fe");
  await expect(
    page.getByTestId("resume-preview-document").getByText(data.title, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: messages.resumePreview.backToWebResume }),
  ).toHaveAttribute("href", "/ko-KR/readme?resume=fe");
  await page.locator("#menubar").getByText(messages.menu.language, { exact: true }).click();
  await page.getByRole("menuitem", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en-US\/resume\/preview\?resume=fe$/);
  await expect(
    page.getByRole("link", { name: englishMessages.resumeLocaleUnavailable.openDefaultLocale }),
  ).toHaveAttribute("href", "/ko-KR/resume/preview?resume=fe");
});

test("미등록·비공개·현재 버전 없음과 없는 locale은 다른 문서로 대체하지 않는다", async ({
  page,
  request,
}) => {
  for (const query of [
    "resume=missing",
    "resume=private",
    "resume=no-current",
    "resume=",
    "resume=pe&resume=fe",
  ]) {
    const response = await page.goto(`/ko-KR/readme?${query}`);
    expect(response?.status()).toBe(404);
    expect((await request.get(`/api/resume-search-index?locale=ko-KR&${query}`)).status()).toBe(
      404,
    );
  }
});

for (const [locale, localeMessages] of [
  ["en-US", englishMessages],
  ["ja-JP", japaneseMessages],
] as const) {
  test(`${locale} 이력서 주소는 본문 대신 한국어 이력서로 안내한다`, async ({ page, request }) => {
    const { data }: { data: ResumeDocument } = await (
      await request.get(`${apiUrl}/resume?locale=ko-KR`)
    ).json();
    const copy = localeMessages.resumeLocaleUnavailable;
    for (const path of ["/readme", "/resume/preview"]) {
      const response = await page.goto(`/${locale}${path}`);
      expect(response?.status()).toBe(200);
      const notice = page.getByTestId("resume-locale-unavailable");
      await expect(notice.getByRole("heading", { name: copy.title, exact: true })).toBeVisible();
      await expect(page).toHaveURL(`/${locale}${path}`);
      await expect(page).toHaveTitle(copy.title);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await expect(page.getByText(data.title, { exact: true })).toHaveCount(0);
      await expect(notice.getByRole("link", { name: copy.openDefaultLocale })).toHaveAttribute(
        "href",
        `/ko-KR${path}?resume=pe`,
      );
      await expect(notice.getByRole("link", { name: copy.askQuestion })).toHaveAttribute(
        "href",
        `/${locale}/resume/question?resume=pe`,
      );
    }
    await page.getByRole("link", { name: copy.openDefaultLocale }).click();
    await expect(page).toHaveURL("/ko-KR/resume/preview?resume=pe");
    await expect(page.getByTestId("resume-preview-document")).toBeVisible();
    expect((await page.goto(`/${locale}/readme?resume=missing`))?.status()).toBe(404);
  });

  test(`${locale} 검색에는 이력서 본문 없이 안내로 가는 README만 남는다`, async ({
    page,
    request,
  }) => {
    const search = await request.get(`/api/resume-search-index?locale=${locale}`);
    expect(search.ok()).toBeTruthy();
    expect(await search.json()).toEqual({ data: [] });

    const indexed = page.waitForResponse(response =>
      response.url().includes("/api/resume-search-index"),
    );
    await gotoWithRetry(page, `/${locale}`);
    await page
      .getByRole("button", { name: localeMessages.sidebar.search, exact: true })
      .first()
      .click();
    await indexed;
    const panel = page.locator("[data-slot='sidebar-content']");
    await panel.getByRole("combobox").fill("README.md");
    const option = panel.getByRole("option");
    await expect(option).toHaveCount(1);
    await expect(
      panel.getByRole("button", { name: localeMessages.sidebar.searchRetry }),
    ).toHaveCount(0);
    await option.click();
    await expect(page).toHaveURL(`/${locale}/readme?resume=pe`);
    await expect(page.getByTestId("resume-locale-unavailable")).toBeVisible();
  });

  test(`${locale} 이력 질문은 안내 화면에서 열어 계속 쓸 수 있다`, async ({ page }) => {
    await gotoWithRetry(page, `/${locale}/readme`);
    await page
      .getByRole("link", { name: localeMessages.resumeLocaleUnavailable.askQuestion })
      .click();
    await expect(page).toHaveURL(`/${locale}/resume/question?resume=pe`);
    await expect(
      page.getByRole("heading", { name: localeMessages.resumeRag.title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: localeMessages.resumeRag.composerLabel }),
    ).toBeEnabled();
    expect((await page.goto(`/${locale}/resume/question?resume=missing`))?.status()).toBe(404);
  });
}

test("문서 버전 갱신이 다음 조회에 반영되고 다른 문서는 바뀌지 않는다", async ({
  page,
  request,
}) => {
  test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
  const pe = await (await request.get(`${apiUrl}/resume?locale=ko-KR`)).json();
  const before = await (await request.get(`${apiUrl}/resume?locale=ko-KR&resume=fe`)).json();
  await gotoWithRetry(page, "/ko-KR/readme?resume=fe");
  await expect(page.getByRole("heading", { name: before.data.title, exact: true })).toBeVisible();
  expect((await request.post(`${apiUrl}/__test__/resume-version?resume=fe`)).status()).toBe(204);
  await page.reload();
  const after = await (await request.get(`${apiUrl}/resume?locale=ko-KR&resume=fe`)).json();
  expect(after.data.versionId).not.toBe(before.data.versionId);
  await expect(page.getByRole("heading", { name: after.data.title, exact: true })).toBeVisible();
  const search = await (
    await request.get("/api/resume-search-index?locale=ko-KR&resume=fe")
  ).json();
  expect(search.data[0].keywords).toContain(after.data.title);
  expect((await (await request.get(`${apiUrl}/resume?locale=ko-KR`)).json()).data.contentHash).toBe(
    pe.data.contentHash,
  );
});

test("education만 있는 문서의 교육정보를 README와 미리보기에 표시하고 빈 링크를 숨긴다", async ({
  page,
  request,
}) => {
  test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
  const { data } = await (await request.get(`${apiUrl}/resume?locale=ko-KR&resume=fe`)).json();
  expect(data.education).toHaveLength(1);
  expect(data.certifications).toEqual([]);
  expect(data.links).toEqual([]);
  for (const route of ["/ko-KR/readme?resume=fe", "/ko-KR/resume/preview?resume=fe"]) {
    await gotoWithRetry(page, route);
    await expect(
      page.getByRole("heading", { name: messages.profile.education, exact: true }),
    ).toBeVisible();
    for (const value of Object.values(data.education[0]) as string[]) {
      await expect(page.getByText(value, { exact: true })).toBeVisible();
    }
    await expect(
      page.getByRole("heading", { name: messages.profile.links, exact: true }),
    ).toHaveCount(0);
  }
});

test("링크가 있는 문서는 README와 미리보기에 같은 링크를 표시한다", async ({ page, request }) => {
  const { data }: { data: ResumeDocument } = await (
    await request.get(`${apiUrl}/resume?locale=ko-KR&resume=pe`)
  ).json();
  test.skip(data.links.length === 0, "선택 문서에 링크가 없습니다.");
  for (const route of ["/ko-KR/readme?resume=pe", "/ko-KR/resume/preview?resume=pe"]) {
    await gotoWithRetry(page, route);
    await expect(
      page.getByRole("heading", { name: messages.profile.links, exact: true }),
    ).toBeVisible();
    for (const url of data.links)
      await expect(page.getByRole("link", { name: url, exact: true })).toHaveAttribute("href", url);
  }
});

test("교육·자격·링크가 모두 빈 문서는 빈 섹션을 표시하지 않는다", async ({ page, request }) => {
  test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
  const { data } = await (
    await request.get(`${apiUrl}/resume?locale=ko-KR&resume=without-extras`)
  ).json();
  expect(data.education).toEqual([]);
  expect(data.certifications).toEqual([]);
  expect(data.links).toEqual([]);
  for (const route of [
    "/ko-KR/readme?resume=without-extras",
    "/ko-KR/resume/preview?resume=without-extras",
  ]) {
    await gotoWithRetry(page, route);
    await expect(
      page.getByRole("heading", { name: messages.profile.education, exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: messages.profile.links, exact: true }),
    ).toHaveCount(0);
  }
});

test("기존 certifications의 과정명과 세부내용도 README와 미리보기에 유지한다", async ({
  page,
  request,
}) => {
  const { data } = await (await request.get(`${apiUrl}/resume?locale=ko-KR&resume=pe`)).json();
  test.skip(data.certifications.length === 0, "선택 문서에 certifications가 없습니다.");
  for (const route of ["/ko-KR/readme?resume=pe", "/ko-KR/resume/preview?resume=pe"]) {
    await gotoWithRetry(page, route);
    for (const certification of data.certifications) {
      await expect(
        page.getByRole("heading", { name: certification.name, exact: true }),
      ).toBeVisible();
      for (const detail of certification.details)
        await expect(page.getByText(detail, { exact: true })).toBeVisible();
    }
  }
});

test("경력과 설명의 achievement를 README와 미리보기에 같은 원문으로 표시한다", async ({
  page,
  request,
}) => {
  test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
  const { data }: { data: ResumeDocument } = await (
    await request.get(`${apiUrl}/resume?locale=ko-KR&resume=fe`)
  ).json();
  const careerAchievements = data.careers.flatMap(career =>
    career.achievement ? [career.achievement] : [],
  );
  const descriptionAchievements = data.careers.flatMap(career =>
    career.projects.flatMap(project =>
      project.descriptions.flatMap(description =>
        description.achievement ? [description.achievement] : [],
      ),
    ),
  );
  expect(careerAchievements).toHaveLength(5);
  expect(descriptionAchievements).toHaveLength(1);
  for (const route of ["/ko-KR/readme?resume=fe", "/ko-KR/resume/preview?resume=fe"]) {
    await gotoWithRetry(page, route);
    if (route.includes("/readme"))
      await page.getByRole("button", { name: messages.readmePage.expand }).click();
    for (const achievement of [...careerAchievements, ...descriptionAchievements])
      await expect(page.getByText(achievement, { exact: true })).toBeVisible();
    await expect(page.getByText(messages.achievement.label, { exact: true })).toHaveCount(6);
  }
});

test("경력 성과의 마지막 기술 줄은 README와 미리보기에서 성과와 따로 표시한다", async ({
  page,
  request,
}) => {
  test.skip(process.env.PLAYWRIGHT_RESUME_FIXTURE !== "1", "테스트 fixture 서버가 필요합니다.");
  const { data }: { data: ResumeDocument } = await (
    await request.get(`${apiUrl}/resume?locale=ko-KR&resume=career-skills`)
  ).json();
  const expected = [
    { summary: "", skills: ["Synthetic Alpha", "Synthetic Beta", "Synthetic Gamma"] },
    {
      summary: "Synthetic career summary line one\nSynthetic career summary line two",
      skills: ["Synthetic Delta", "Synthetic Epsilon"],
    },
    { summary: data.careers[2].achievement!, skills: [] },
  ];
  expect(data.careers.map(career => career.achievement)).toEqual(
    expected.map(({ summary, skills }) =>
      [summary, skills.length ? `기술: ${skills.join(", ")}` : ""].filter(Boolean).join("\n"),
    ),
  );

  await gotoWithRetry(page, "/ko-KR/resume/preview?resume=career-skills");
  for (const [index, { summary, skills }] of expected.entries()) {
    const career = page.locator(".resume-preview-career").nth(index);
    await expect(career.getByText(messages.achievement.label, { exact: true })).toHaveCount(
      summary ? 1 : 0,
    );
    if (summary) await expect(career.getByText(summary, { exact: true })).toBeVisible();
    const skillLine = career.getByTestId("resume-preview-career-skills");
    if (skills.length) {
      await expect(skillLine).toHaveText(
        `${messages.descriptionItem.techStack} ${skills.join(", ")}`,
      );
    } else {
      await expect(skillLine).toHaveCount(0);
    }
    await expect(career.getByText(/기술\s*:/)).toHaveCount(0);
  }

  await gotoWithRetry(page, "/ko-KR/readme?resume=career-skills");
  for (const [index, { summary, skills }] of expected.entries()) {
    const career = page.locator(`#career_${index}`);
    if (summary) await expect(career.getByText(summary, { exact: true })).toBeVisible();
    for (const skill of skills)
      await expect(career.getByText(skill, { exact: true })).toBeVisible();
    await expect(career.getByText(/기술\s*:/)).toHaveCount(0);
  }
});

test("README에서 소개와 회사별 프로젝트를 접고 전체를 다시 펼친다", async ({ page, request }) => {
  const { data }: { data: ResumeDocument } = await (
    await request.get(`${apiUrl}/resume?locale=ko-KR`)
  ).json();
  await gotoWithRetry(page, "/ko-KR/readme");
  const readme = page.getByTestId("resume-readme");
  const intro = readme.getByRole("button", { name: messages.readmePage.more });
  if (data.introduction.length > 2) {
    await intro.click();
    await expect(readme.getByRole("button", { name: messages.readmePage.less })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  } else {
    await expect(intro).toHaveCount(0);
  }
  const career = readme.locator("#career_0");
  const company = career.locator(":scope > header h2 button");
  const project = career.locator("article h3 button").first();
  await expect(project).toHaveAttribute("aria-expanded", "false");
  await project.click();
  await expect(project).toHaveAttribute("aria-expanded", "true");
  await company.click();
  await expect(project).toBeHidden();
  await readme.getByRole("button", { name: messages.readmePage.expand }).click();
  await expect(project).toBeVisible();
  await expect(readme.locator('article h3 button[aria-expanded="false"]')).toHaveCount(0);
  await readme.getByRole("button", { name: messages.readmePage.collapse }).click();
  await expect(project).toHaveAttribute("aria-expanded", "false");
});

test("첫 화면의 스크립트가 늦게 준비돼도 사용자가 내려간 위치를 유지한다", async ({ page }) => {
  let releaseScripts = () => {};
  const gate = new Promise<void>(resolve => {
    releaseScripts = resolve;
  });
  await page.route("**/_next/static/chunks/**", async route => {
    await gate;
    await route.continue();
  });
  const scroll = page.locator("#main-scroll-container");
  const personal = page.locator("#personal-projects");
  try {
    await page.goto("/ko-KR/readme", { waitUntil: "commit" });
    await expect(personal).toBeVisible();
    await personal.evaluate(element => element.scrollIntoView({ block: "center" }));
    await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  } finally {
    releaseScripts();
  }
  await expect(
    page.getByTestId("history-tab-rail").locator('button[aria-current="page"]'),
  ).toBeVisible();
  await expect(personal).toBeInViewport();
  await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
});
