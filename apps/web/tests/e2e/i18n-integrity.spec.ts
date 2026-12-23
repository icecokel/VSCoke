import { expect, test } from "@playwright/test";
import type { ResumeDocument } from "@/services/resume-service";
import {
  escapeRegExp,
  expectPath,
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

interface ResumeProjectCopy {
  title: string;
  descriptions: Array<{
    subtitle: string;
    detail?: string;
    skills?: string;
    tasks?: string[];
  }>;
}

interface ResumeCopyMessages {
  resume: {
    title: string;
    introduction: string[];
    careers: {
      oprimed: {
        role: string;
        projects: {
          medicalFrontendProductization: ResumeProjectCopy;
        };
      };
      codecrayon: {
        role: string;
        projects: {
          commerceBackoffice: ResumeProjectCopy;
          shortimePlayground: ResumeProjectCopy;
          subtitleSystem: ResumeProjectCopy;
        };
      };
      allofthem: {
        role: string;
        projects: {
          insuranceSubscription: ResumeProjectCopy;
          insuranceResponsive: ResumeProjectCopy;
        };
      };
      datalogics: {
        role: string;
        projects: {
          consularCallCenter: ResumeProjectCopy;
          smartDis: ResumeProjectCopy;
        };
      };
      datalogicsInfra: {
        role: string;
        projects: {
          policyCoordination: ResumeProjectCopy;
          socialSecurity: ResumeProjectCopy;
          childProtection: ResumeProjectCopy;
        };
      };
    };
  };
}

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

  test("최신 베이스 이력서 핵심 문구가 모든 locale에 반영되어 있다", () => {
    const koMessages = loadMessages("ko-KR") as AppMessages & ResumeCopyMessages;
    const enMessages = loadMessages("en-US") as AppMessages & ResumeCopyMessages;
    const jaMessages = loadMessages("ja-JP") as AppMessages & ResumeCopyMessages;

    expect(koMessages.resume.title).toBe("비즈니스 가치를 만들고, 팀의 고통을 줄이는 개발자");
    expect(enMessages.resume.title).toBe(
      "A developer who creates business value and reduces team pain points",
    );
    expect(jaMessages.resume.title).toBe("ビジネス価値を生み出し、チームの負担を減らす開発者");

    for (const messages of [koMessages, enMessages, jaMessages]) {
      expect(messages.resume.introduction).toHaveLength(5);
    }
    expect(koMessages.resume.introduction[0]).toBe(
      "안녕하세요. 프론트엔드를 중심으로 제품과 운영에 필요한 기능을 개발해 온 이상민입니다.",
    );
    expect(koMessages.resume.introduction[3]).toContain("LLM Wiki와 MCP");
    expect(enMessages.resume.introduction[3]).toContain("LLM Wiki and MCP");
    expect(jaMessages.resume.introduction[1]).toContain("ログ保存、リクエスト追跡");

    expect(
      koMessages.resume.careers.oprimed.projects.medicalFrontendProductization.descriptions.map(
        description => description.subtitle,
      ),
    ).toEqual(["의료·임상 분석 화면 개발", "AI 개발 도구 활용 경험", "개발 환경과 백엔드 운영"]);
    expect(
      enMessages.resume.careers.oprimed.projects.medicalFrontendProductization.descriptions.map(
        description => description.subtitle,
      ),
    ).toEqual([
      "Medical and Clinical Analysis Screen Development",
      "AI Development Tooling Experience",
      "Development Environment and Backend Operations",
    ]);
    expect(
      jaMessages.resume.careers.oprimed.projects.medicalFrontendProductization.descriptions.map(
        description => description.subtitle,
      ),
    ).toEqual(["医療・臨床分析画面の開発", "AI開発ツールの活用経験", "開発環境とバックエンド運用"]);
    expect(koMessages.resume.careers.oprimed.role).toBe("풀스택 개발자");
    expect(
      koMessages.resume.careers.oprimed.projects.medicalFrontendProductization.descriptions[0]
        ?.tasks?.[3],
    ).toContain("약 95%");
    expect(
      enMessages.resume.careers.oprimed.projects.medicalFrontendProductization.descriptions[1]
        ?.tasks?.[1],
    ).toContain("local LLM Wiki");
    expect(
      jaMessages.resume.careers.oprimed.projects.medicalFrontendProductization.descriptions[2]
        ?.skills,
    ).toContain("Django REST Framework");

    expect([
      koMessages.resume.careers.codecrayon.projects.commerceBackoffice.title,
      koMessages.resume.careers.codecrayon.projects.shortimePlayground.title,
      koMessages.resume.careers.codecrayon.projects.subtitleSystem.title,
    ]).toEqual(["고객용 커머스", "WebView 제품과 웹게임", "AI 활용과 콘텐츠 운영 도구"]);
    expect([
      enMessages.resume.careers.codecrayon.projects.commerceBackoffice.title,
      enMessages.resume.careers.codecrayon.projects.shortimePlayground.title,
      enMessages.resume.careers.codecrayon.projects.subtitleSystem.title,
    ]).toEqual([
      "Customer-Facing Commerce",
      "WebView Products and Web Games",
      "AI Use and Content Operations Tools",
    ]);
    expect([
      jaMessages.resume.careers.codecrayon.projects.commerceBackoffice.title,
      jaMessages.resume.careers.codecrayon.projects.shortimePlayground.title,
      jaMessages.resume.careers.codecrayon.projects.subtitleSystem.title,
    ]).toEqual([
      "顧客向けコマース",
      "WebViewプロダクトとWebゲーム",
      "AI活用とコンテンツ運用ツール",
    ]);
    expect(
      koMessages.resume.careers.codecrayon.projects.commerceBackoffice.descriptions[0]?.tasks?.[0],
    ).toContain("한국어·일본어·영어·번체 중국어");
    expect(
      koMessages.resume.careers.codecrayon.projects.commerceBackoffice.descriptions[1]?.subtitle,
    ).toBe("판매자 화면과 운영자 백오피스");
    expect(
      koMessages.resume.careers.codecrayon.projects.shortimePlayground.descriptions[0]?.tasks?.[1],
    ).toContain("2,000~3,000명");
    expect(
      koMessages.resume.careers.codecrayon.projects.subtitleSystem.descriptions[0]?.tasks?.[1],
    ).toContain("상품 블로그 초안을 AI로 생성하는 프로토타입");

    expect(koMessages.resume.careers.allofthem.projects.insuranceSubscription.title).toBe(
      "공통 가입 진입과 성능 개선",
    );
    expect(enMessages.resume.careers.allofthem.projects.insuranceResponsive.title).toBe(
      "Subscription and Operations Systems",
    );
    expect(
      koMessages.resume.careers.allofthem.projects.insuranceSubscription.descriptions[0]?.tasks,
    ).toHaveLength(2);
    expect(
      jaMessages.resume.careers.allofthem.projects.insuranceResponsive.descriptions[0]?.tasks,
    ).toHaveLength(2);

    expect(koMessages.resume.careers.datalogics.projects.consularCallCenter.title).toBe(
      "외교부 영사콜센터 유지보수",
    );
    expect(enMessages.resume.careers.datalogics.projects.consularCallCenter.title).toBe(
      "Ministry of Foreign Affairs Consular Call Center Maintenance",
    );
    expect(jaMessages.resume.careers.datalogics.projects.consularCallCenter.title).toBe(
      "外交部領事コールセンター保守",
    );
    expect(koMessages.resume.careers.datalogics.projects.smartDis.title).toBe(
      "Smart-DIS 데이터 마이그레이션과 실행 환경 전환",
    );
    expect(
      koMessages.resume.careers.datalogics.projects.consularCallCenter.descriptions[0]?.tasks,
    ).toHaveLength(1);
    expect(
      koMessages.resume.careers.datalogicsInfra.projects.policyCoordination.descriptions[0]?.tasks,
    ).toHaveLength(1);
    expect(
      enMessages.resume.careers.datalogicsInfra.projects.policyCoordination.descriptions[0]?.skills,
    ).toContain("L2/L3");
    expect(
      jaMessages.resume.careers.datalogicsInfra.projects.childProtection.descriptions[0]
        ?.tasks?.[0],
    ).toContain("児童保護専門機関");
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
    // 이력서 본문은 DB 버전으로 바뀌므로 고정 문구 대신 같은 API 응답을 기준으로 확인한다.
    const response = await request.get(`${process.env.NEXT_PUBLIC_API_URL}/resume?locale=ko-KR`);
    expect(response.ok()).toBeTruthy();
    const { data: document } = (await response.json()) as { data: ResumeDocument };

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
