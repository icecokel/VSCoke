import { chatDefinitions } from './chat-definition';
import { DataSource } from 'typeorm';
import { ResumeRagRetrieverService } from './resume-rag-retriever.service';
import type { ResumeRagConfig } from './resume-rag.config';
import type { ResumeRagKeywordService } from './resume-rag-keyword.service';
import { createResumeRagSearchTokens } from './resume-rag-keyword-gate';

const createConfig = (
  overrides: Partial<ResumeRagConfig> = {},
): ResumeRagConfig => ({
  topK: 5,
  minSimilarity: 0.1,
  chunkSize: 1200,
  chunkOverlap: 120,
  chatModel: 'claude-sonnet-5-5',
  chatTimeoutMs: 45_000,
  allowedVisibilities: ['public'],
  allowedSourceTypes: ['app_resume', 'career_data'],
  ...overrides,
});

const createService = (
  dataSource: DataSource,
  config: ResumeRagConfig,
  keywordService: ResumeRagKeywordService = {
    createSearchTokens: jest.fn((question: string) =>
      Promise.resolve(createResumeRagSearchTokens(question)),
    ),
  } as unknown as ResumeRagKeywordService,
): ResumeRagRetrieverService =>
  new ResumeRagRetrieverService(dataSource, config, keywordService, {
    embed: jest.fn(),
  });

describe('ResumeRagRetrieverService', () => {
  it.each(['main', 'resume'] as const)(
    '%s 키워드 검색은 채널별 공개 원본만 조회한다',
    async (channel) => {
      const query = jest.fn().mockResolvedValue([
        {
          id: 'item-1',
          title: '대표 프로젝트',
          bodyText: 'VSCoke 대표 프로젝트와 NestJS API 개선 경험',
          sourcePath: 'resume/projects.md',
          sourceKey: 'projects#vscoke',
          metadata: { sectionPath: 'Projects', version: 'current' },
        },
      ]);
      const dataSource = { query } as unknown as DataSource;
      const service = createService(
        dataSource,
        createConfig({
          allowedVisibilities: ['public', 'limited'],
        }),
      );

      const result = await service.retrieve({
        channel,
        question: '대표 프로젝트가 뭐야?',
        locale: 'ko-KR',
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        id: 'item-1',
        title: '대표 프로젝트',
        content: 'VSCoke 대표 프로젝트와 NestJS API 개선 경험',
        sourcePath: 'resume/projects.md',
        sourceKey: 'projects#vscoke',
        citationMetadata: { sectionPath: 'Projects', version: 'current' },
      });
      expect(typeof result[0].similarity).toBe('number');

      const calls = query.mock.calls as Array<[string, unknown[]]>;
      expect(calls).toHaveLength(1);
      const [sql, params] = calls[0];
      expect(sql).toContain('FROM resume_source_items');
      expect(sql).toContain('AND "itemType" = ANY($4)');
      expect(sql.indexOf('AS current_items')).toBeLessThan(
        sql.indexOf('AND "itemType" = ANY($4)'),
      );
      expect(sql).not.toContain('resume_vector_chunks');
      expect(sql).toContain(`"status" = 'active'`);
      expect(sql).toContain('"vectorize" = TRUE');
      expect(sql).toContain('"visibility" = ANY($1)');
      expect(sql).toContain('"locale" IS NULL OR "locale" = $2');
      expect(sql).toContain('"sourceType" = ANY($3)');
      expect(params).toEqual([
        ['public', 'limited'],
        'ko-KR',
        channel === 'resume' ? ['career_data'] : ['app_resume', 'career_data'],
        chatDefinitions[channel].itemTypes,
      ]);
    },
  );

  it('키워드 검색 결과에도 범위를 한정하는 문장을 싣지 않는다', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'item-1',
        itemType: 'project_detail',
        title: '검색 도구',
        bodyText:
          '검색 도구를 만들었습니다. 탐지 정확도를 의미하는 수치는 아닙니다.',
        sourcePath: 'resume/tool.md',
        sourceKey: 'tool',
        metadata: {},
      },
    ]);
    const service = createService(
      { query } as unknown as DataSource,
      createConfig(),
    );

    const result = await service.retrieve({
      channel: 'resume',
      question: '검색 도구',
      locale: 'ko-KR',
    });

    expect(result.map((chunk) => chunk.content)).toEqual([
      '검색 도구를 만들었습니다.',
    ]);
  });

  it('matches Korean query terms after stripping common particles', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'item-1',
        title: '운영 경험',
        bodyText: '배포 자동화와 운영 안정성 개선',
        sourcePath: 'resume/operations.md',
        sourceKey: 'operations',
        metadata: {},
      },
      {
        id: 'item-2',
        title: '대표 프로젝트',
        bodyText: '대표 프로젝트는 VSCoke 이력서 RAG와 게임 기능입니다.',
        sourcePath: 'resume/projects.md',
        sourceKey: 'projects',
        metadata: { sectionPath: 'Projects' },
      },
    ]);
    const dataSource = { query } as unknown as DataSource;
    const service = createService(
      dataSource,
      createConfig({ topK: 1, minSimilarity: 0.1 }),
    );

    const result = await service.retrieve({
      channel: 'resume',
      question: '대표 프로젝트가 뭐야?',
      locale: 'ko-KR',
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(
      expect.objectContaining({
        id: 'item-2',
        content: '대표 프로젝트는 VSCoke 이력서 RAG와 게임 기능입니다.',
      }),
    );
    expect(result[0].similarity).toBeGreaterThan(0);
    expect(result[0].similarity).toBeLessThanOrEqual(1);
  });

  it('expands compact resume keywords before scoring source items', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'item-1',
        title: '프론트엔드 CI/CD 및 배포 환경 정리',
        bodyText: 'GitHub Actions 기반 배포와 검증 흐름을 정리했습니다.',
        sourcePath: 'resume/oprimed.md',
        sourceKey: 'oprimed#delivery',
        metadata: { sectionPath: 'Oprimed' },
      },
    ]);
    const dataSource = { query } as unknown as DataSource;
    const service = createService(
      dataSource,
      createConfig({ topK: 1, minSimilarity: 0.1 }),
    );

    const result = await service.retrieve({
      channel: 'resume',
      question: 'cicd경험',
      locale: 'ko-KR',
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(
      expect.objectContaining({
        id: 'item-1',
        title: '프론트엔드 CI/CD 및 배포 환경 정리',
      }),
    );
  });

  it('uses database-backed keyword expansions when scoring source items', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'item-1',
        title: '배포 검증 흐름',
        bodyText:
          'GitHub Actions와 pre-push 검증으로 배포 신뢰도를 높였습니다.',
        sourcePath: 'resume/delivery.md',
        sourceKey: 'delivery#verification',
        metadata: {},
      },
    ]);
    const dataSource = { query } as unknown as DataSource;
    const createSearchTokens = jest
      .fn()
      .mockResolvedValue(['운영키워드', '배포', '검증']);
    const keywordService = {
      createSearchTokens,
    } as unknown as ResumeRagKeywordService;
    const service = createService(
      dataSource,
      createConfig({ topK: 1, minSimilarity: 0.1 }),
      keywordService,
    );

    const result = await service.retrieve({
      channel: 'resume',
      question: '운영키워드',
      locale: 'ko-KR',
    });

    expect(result).toContainEqual(expect.objectContaining({ id: 'item-1' }));
    expect(createSearchTokens).toHaveBeenCalledWith('운영키워드');
  });

  it('질문을 사전 차단하지 않고 검색한 뒤 근거가 없으면 빈 결과를 반환한다', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'item-1',
        title: '대표 프로젝트',
        bodyText: 'VSCoke 메인 채팅과 이력 검색을 개발했습니다.',
        sourcePath: 'resume/projects.md',
        sourceKey: 'projects#vscoke',
        metadata: {},
      },
    ]);
    const createSearchTokens = jest
      .fn()
      .mockResolvedValue(['오늘', '날씨', '어때']);
    const service = createService(
      { query } as unknown as DataSource,
      createConfig({ minSimilarity: 0.1 }),
      { createSearchTokens } as unknown as ResumeRagKeywordService,
    );

    await expect(
      service.retrieve({
        channel: 'resume',
        question: '오늘 날씨 어때?',
        locale: 'ko-KR',
      }),
    ).resolves.toEqual([]);
    expect(createSearchTokens).toHaveBeenCalledWith('오늘 날씨 어때?');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('expands source-backed domain keywords for compact Korean questions', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'webview',
        title: '모바일 웹뷰 Playground 기획·구축',
        bodyText:
          '앱 배포 없이 이벤트와 게임형 콘텐츠를 운영하는 웹뷰 영역을 개발했습니다.',
        sourcePath: 'resume/code-crayon.md',
        sourceKey: 'code-crayon#webview',
        metadata: {},
      },
      {
        id: 'translation',
        title: '자막 번역 관리 도구로 콘텐츠 운영 자동화',
        bodyText:
          'CLI로 처리하던 자막 번역을 웹 관리 도구로 옮기고 번역 검수와 프롬프트를 관리했습니다.',
        sourcePath: 'resume/code-crayon.md',
        sourceKey: 'code-crayon#translation',
        metadata: {},
      },
      {
        id: 'performance',
        title: '렌더링 성능과 브라우저 호환성 개선',
        bodyText:
          'Lighthouse 기준 LCP와 Speed Index를 낮추고 Chrome, Safari 대응을 확인했습니다.',
        sourcePath: 'resume/performance.md',
        sourceKey: 'performance#browser',
        metadata: {},
      },
      {
        id: 'backoffice',
        title: '커머스·백오피스 개발',
        bodyText:
          '주문, 상품, 셀러, 정산, 이벤트, 문의 관리 화면과 공통 테이블·폼 컴포넌트를 개발했습니다.',
        sourcePath: 'resume/code-crayon.md',
        sourceKey: 'code-crayon#backoffice',
        metadata: {},
      },
      {
        id: 'operations',
        title: '운영 중인 서비스의 유지보수, API 개발, 장애 대응',
        bodyText:
          '사용자 영향, 재현 가능성, 수정 범위를 기준으로 이슈를 분리하고 운영팀과 공유했습니다.',
        sourcePath: 'resume/datalogics.md',
        sourceKey: 'datalogics#operations',
        metadata: {},
      },
    ]);
    const dataSource = { query } as unknown as DataSource;
    const service = createService(
      dataSource,
      createConfig({ topK: 5, minSimilarity: 0.1 }),
    );

    await expect(
      service.retrieve({
        channel: 'resume',
        question: '웹뷰경험',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'webview' }));
    await expect(
      service.retrieve({
        channel: 'resume',
        question: '번역자동화',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'translation' }));
    await expect(
      service.retrieve({
        channel: 'resume',
        question: '성능최적화',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'performance' }));
    await expect(
      service.retrieve({
        channel: 'resume',
        question: '백오피스운영',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'backoffice' }));
    await expect(
      service.retrieve({
        channel: 'resume',
        question: '장애대응',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'operations' }));
  });

  it('expands common resume wording that is grounded in the resume corpus', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'product-design',
        title: '제품 문제 해결과 화면 흐름 설계',
        bodyText:
          '제품 요구사항을 입력, 실행, 결과 확인 단계로 나누고 프론트엔드 구조를 설계했습니다.',
        sourcePath: 'resume/product.md',
        sourceKey: 'product#design',
        metadata: {},
      },
      {
        id: 'usability',
        title: '운영자 사용성과 유지보수성 개선',
        bodyText:
          '관리자 화면의 반복 작업을 줄이고 공통 컴포넌트와 디자인 시스템 기준을 적용했습니다.',
        sourcePath: 'resume/usability.md',
        sourceKey: 'usability#admin',
        metadata: {},
      },
      {
        id: 'type-modeling',
        title: 'API 연동과 타입 모델링',
        bodyText:
          '로딩, 에러, 유효성 검사와 타입 미지정 데이터를 타입 모델링해 유지보수 부담을 줄였습니다.',
        sourcePath: 'resume/types.md',
        sourceKey: 'types#modeling',
        metadata: {},
      },
      {
        id: 'web-vitals',
        title: 'Web Vitals 기반 성능 튜닝',
        bodyText:
          'Web Vitals, TTFB, Cache-Control, SWR 캐시 기준으로 응답 속도와 렌더링 성능을 확인했습니다.',
        sourcePath: 'resume/performance.md',
        sourceKey: 'performance#web-vitals',
        metadata: {},
      },
    ]);
    const dataSource = { query } as unknown as DataSource;
    const service = createService(
      dataSource,
      createConfig({ topK: 4, minSimilarity: 0.1 }),
    );

    await expect(
      service.retrieve({
        channel: 'resume',
        question: '제품설계',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(
      expect.objectContaining({ id: 'product-design' }),
    );
    await expect(
      service.retrieve({
        channel: 'resume',
        question: '사용성개선',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'usability' }));
    await expect(
      service.retrieve({
        channel: 'resume',
        question: '타입모델링',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'type-modeling' }));
    await expect(
      service.retrieve({
        channel: 'resume',
        question: 'webvitals',
        locale: 'ko-KR',
      }),
    ).resolves.toContainEqual(expect.objectContaining({ id: 'web-vitals' }));
  });
  describe('영어 대명사와 회사 이름 all of them', () => {
    const rows = [
      {
        id: 'insurance',
        title:
          'all of them Co., Ltd. · Japan · 고객사 유입부터 가입·운영까지 이어지는 보험 제품',
        bodyText:
          '여러 고객사 페이지에서 같은 보험 가입 모달을 재사용할 수 있도록 공통 SDK를 만들었습니다.',
        sourcePath: 'career-data',
        sourceKey: 'career-bullet/insurance-sdk',
        metadata: {},
      },
      {
        id: 'design-system',
        title: 'Oprimed · 의료 제품의 프론트엔드 기반',
        bodyText:
          '여러 제품이 같은 화면 규칙을 쓰도록 디자인 시스템 패키지를 만들고 관리자 화면에 적용했습니다.',
        sourcePath: 'career-data',
        sourceKey: 'career-bullet/design-system',
        metadata: {},
      },
    ];
    const retrieve = (question: string) =>
      createService(
        { query: jest.fn().mockResolvedValue(rows) } as unknown as DataSource,
        createConfig({ topK: 5, minSimilarity: 0.1 }),
      ).retrieve({ channel: 'resume', question, locale: 'en-US' });

    it.each([
      'Which companies has he worked at, and what did he do at each of them?',
      'What did his teams ask of him, and how did he help them?',
    ])(
      '대명사 them이 회사 이름에 걸려 "%s"에 그 회사만 나오지 않는다',
      async (question) => {
        await expect(retrieve(question)).resolves.toEqual([]);
      },
    );

    it.each([
      'What did you do at All of Them?',
      'Tell me about his work at all of them Co., Ltd.',
    ])(
      '회사를 직접 물은 "%s"에는 그 회사 자료를 먼저 돌려준다',
      async (question) => {
        const result = await retrieve(question);
        expect(result[0]).toMatchObject({ id: 'insurance' });
        expect(result[0].similarity).toBeGreaterThan(
          result[1]?.similarity ?? 0,
        );
      },
    );
  });

  it('긴 문서 뒤쪽에 있는 검색 근거를 잘라내지 않고 해당 청크를 선택한다', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        id: 'version',
        title: '공개 이력서',
        bodyText: `${'이전 경력 설명 '.repeat(900)}\n\n후반 경력: Uniquelatefact 배포 사고를 해결했습니다.`,
        sourcePath: 'career-data',
        sourceKey: 'resume-detail/document',
        metadata: {},
      },
    ]);
    const service = createService(
      { query } as unknown as DataSource,
      createConfig({ topK: 1 }),
      {
        createSearchTokens: jest.fn().mockResolvedValue(['uniquelatefact']),
      } as unknown as ResumeRagKeywordService,
    );
    const result = await service.retrieve({
      channel: 'resume',
      question: 'Uniquelatefact',
      locale: 'ko-KR',
    });
    expect(result).toHaveLength(1);
    expect(result[0].content).toContain('Uniquelatefact 배포 사고');
    expect(result[0].content.length).toBeLessThanOrEqual(1200);
  });
  it.each(['tailmarkerfe', 'detailmarker'])(
    '39개 확장어가 있어도 질문의 직접 검색어 %s를 희석하지 않는다',
    async (marker) => {
      const tokens = createResumeRagSearchTokens(`project ${marker}`);
      expect(tokens).toHaveLength(39);
      const query = jest.fn().mockResolvedValue([
        {
          id: 'version',
          title: 'Synthetic document',
          bodyText: `${'Unrelated synthetic section. '.repeat(180)}\n\n${marker}: approved late career evidence.`,
          sourcePath: 'career-data',
          sourceKey: 'resume-detail/synthetic',
          metadata: {},
        },
        {
          id: 'unrelated',
          title: 'Unrelated',
          bodyText: 'No matching evidence',
          sourcePath: 'career-data',
          sourceKey: 'unrelated',
          metadata: {},
        },
      ]);
      const service = createService(
        { query } as unknown as DataSource,
        createConfig({ topK: 1 }),
      );
      const result = await service.retrieve({
        channel: 'resume',
        question: `project ${marker}`,
        locale: 'ko-KR',
      });
      expect(result).toHaveLength(1);
      expect(result[0].content).toContain(
        `${marker}: approved late career evidence`,
      );
      expect(result[0].similarity).toBeGreaterThanOrEqual(0.5);
      expect(result[0].content.length).toBeLessThanOrEqual(1200);
    },
  );
});
