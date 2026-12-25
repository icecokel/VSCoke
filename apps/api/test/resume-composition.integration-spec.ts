import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestDataSourceOptions } from '../src/test-data-source';
import { CreateResumeRagTables1760000000000 } from '../src/migrations/1760000000000-create-resume-rag-tables';
import { CreateResumeRagKeywords1793836800000 } from '../src/migrations/1793836800000-create-resume-rag-keywords';
import { CreateResumeRagChatLogs1794873600000 } from '../src/migrations/1794873600000-create-resume-rag-chat-logs';
import { CreateResumeChatConversations1795000000000 } from '../src/migrations/1795000000000-create-resume-chat-conversations';
import { CreateSharedCareerData1795000000004 } from '../src/migrations/1795000000004-create-shared-career-data';
import { AddResumeSoftDelete1795000000005 } from '../src/migrations/1795000000005-add-resume-soft-delete';
import { AddCareerCuration1795000000006 } from '../src/migrations/1795000000006-add-career-curation';
import { AddCareerBulletShortText1795250000001 } from '../src/migrations/1795250000001-add-career-bullet-short-text';
import { AddResumeComposition1795250000003 } from '../src/migrations/1795250000003-add-resume-composition';
import { CareerDataService } from '../src/career-data/career-data.service';
import {
  CareerCurationDto,
  CareerDataUpsertDto,
  ResumeCompositionSaveDto,
  ResumeDetailSaveDto,
  ResumeTemplateSaveDto,
  ResumeVersionSaveDto,
} from '../src/career-data/career-data.dto';
import { ResumeService } from '../src/resume/resume.service';
import { createLegacyResumeTables } from './support/synthetic-resume-migration';

const schemaName = `composition_${randomUUID().replaceAll('-', '')}_test`;
const snapshot = {
  name: 'Snapshot Person',
  title: 'Snapshot Resume',
  contact: { email: 'test@example.test', phone: '' },
  introduction: ['Snapshot'],
  totalExperience: '',
  lastUpdated: '2026.01',
  careers: [],
  education: [],
  skills: [],
  certifications: [],
  links: [],
  personalProjects: [],
};
const template = {
  name: 'Synthetic Person',
  contact: { email: 'test@example.test', phone: '' },
  intro: 'Synthetic intro',
  companies: [
    {
      key: 'synthetic',
      name: 'Synthetic Co',
      period: '2024 - 2026',
      role: 'Engineer',
      description: 'Synthetic description',
      tech: ['TypeScript'],
    },
  ],
  // 조립에 쓰지 않는 칸도 그대로 저장한다.
  personalProjects: { Side: { line: '2026', links: {} } },
};

describe('불렛 id 조합 이력서 PostgreSQL 저장·조회', () => {
  let db: DataSource;
  let writer: CareerDataService;
  let reader: ResumeService;
  const migration = new AddResumeComposition1795250000003();
  const ids = {
    experience: randomUUID(),
    facts: [randomUUID(), randomUUID(), randomUUID()],
    bullets: [randomUUID(), randomUUID(), randomUUID()],
  };
  const key = 'pe';
  const run = async (direction: 'up' | 'down') => {
    const runner = db.createQueryRunner();
    try {
      await migration[direction](runner);
    } finally {
      await runner.release();
    }
  };
  const curation = (
    index: number,
    expectedCurationRevision: number,
    fields: Record<string, unknown> = {},
  ) =>
    plainToInstance(CareerCurationDto, {
      bullets: [
        {
          id: ids.bullets[index],
          expectedCurationRevision,
          tracks: ['pe'],
          tier: 'representative',
          variantGroup: `synthetic-${index}`,
          aiInvolvement: null,
          curationNote: null,
          shortText: `한국어 ${index} 첫 줄\n한국어 ${index} 둘째 줄`,
          ...fields,
        },
      ],
      facts: [],
    });
  const bulletRow = async (index: number) =>
    (
      await db.query<Record<string, unknown>[]>(
        'SELECT * FROM career_bullets WHERE id=$1',
        [ids.bullets[index]],
      )
    )[0];
  const composition = (
    expectedRevision: number,
    bullets: string[],
    fields: Record<string, unknown> = {},
  ) =>
    plainToInstance(ResumeCompositionSaveDto, {
      expectedRevision,
      name: 'PE 기본',
      title: '조합 이력서',
      profile: 'pe',
      bullets: { synthetic: bullets },
      ...fields,
    });
  const tasks = async (locale: 'ko-KR' | 'en-US' = 'ko-KR') =>
    (await reader.getDocument(locale, key)).careers.flatMap((career) =>
      career.projects.map((project) => ({
        id: project.id,
        title: project.title,
        fileRef: project.fileRef,
        tasks: project.descriptions[0].tasks,
      })),
    );

  beforeAll(async () => {
    db = new DataSource({
      ...createTestDataSourceOptions(),
      type: 'postgres',
      schema: schemaName,
      entities: [],
      migrations: [],
      extra: { options: `-c search_path=${schemaName},public` },
    } as ConstructorParameters<typeof DataSource>[0]);
    await db.initialize();
    await db.query(`CREATE SCHEMA "${schemaName}"`);
    const runner = db.createQueryRunner();
    try {
      await new CreateResumeRagTables1760000000000().up(runner);
      await new CreateResumeChatConversations1795000000000().up(runner);
      await createLegacyResumeTables(runner);
      await new CreateSharedCareerData1795000000004().up(runner);
      await new CreateResumeRagKeywords1793836800000().up(runner);
      await new CreateResumeRagChatLogs1794873600000().up(runner);
      await new AddResumeSoftDelete1795000000005().up(runner);
      await new AddCareerCuration1795000000006().up(runner);
      await new AddCareerBulletShortText1795250000001().up(runner);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    writer = new CareerDataService(db);
    reader = new ResumeService(db);
    await writer.upsertData(
      plainToInstance(CareerDataUpsertDto, {
        experiences: [
          {
            id: ids.experience,
            expectedRevision: 0,
            company: 'Synthetic Co',
            title: 'Internal project',
            publicTitle: 'Public project',
          },
        ],
        facts: ids.facts.map((id, index) => ({
          id,
          experienceId: ids.experience,
          expectedRevision: 0,
          kind: 'action',
          content: `Synthetic fact ${index}`,
          verificationStatus: 'confirmed',
          visibility: 'public',
          evidence: [
            { kind: 'code', locator: 'private/source.ts', as_of: '2026-11-01' },
          ],
        })),
        keywords: [],
        bullets: ids.bullets.map((id, index) => ({
          id,
          experienceId: ids.experience,
          expectedRevision: 0,
          text: `Synthetic detail ${index}`,
          focus: null,
          status: 'ready',
          visibility: 'public',
          facts: [{ factId: ids.facts[index], factRevision: 1 }],
          keywordIds: [],
          sourceRefs: [],
          reviewNote: null,
        })),
      }),
    );
    // 조합 방식 이전에 발행한 공개 버전.
    await writer.saveVersion(
      plainToInstance(ResumeVersionSaveDto, {
        key,
        kind: 'base',
        track: 'product-engineer',
        locale: 'ko-KR',
        visibility: 'public',
        expectedRevision: 0,
        expectedCurrentVersionId: null,
        versionName: 'v1',
        content: snapshot,
        dependencies: [],
      }),
    );
  });
  afterAll(async () => {
    if (db?.isInitialized) {
      await db.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await db.destroy();
    }
  });

  it('조합이나 공통 정보가 없으면 저장된 버전을 그대로 돌려준다', async () => {
    expect(await reader.getDocument('ko-KR', key)).toMatchObject({
      name: 'Snapshot Person',
      versionName: 'v1',
    });
    await writer.saveComposition(key, composition(0, [ids.bullets[0]]));
    expect((await reader.getDocument('ko-KR', key)).versionName).toBe('v1');
  });

  it.each([
    ["title=' '"],
    [`title_en='${'a'.repeat(201)}'`],
    ["title_ja=''"],
    ["short_text_en=' '"],
    [`short_text_ja='${'a'.repeat(1501)}'`],
  ])('CHECK 제약은 %s를 거부한다', async (assignment) => {
    await expect(
      db.query(`UPDATE career_bullets SET ${assignment} WHERE id=$1`, [
        ids.bullets[0],
      ]),
    ).rejects.toThrow('check constraint');
  });

  it('없는 상세 문서는 불렛에 연결하지 못한다', async () => {
    await expect(
      writer.curateData(curation(0, 0, { detailSlug: 'missing-detail' })),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('제목·번역·상세 연결을 저장하고 내용 revision은 바꾸지 않는다', async () => {
    await writer.saveDetail(
      'synthetic-detail',
      plainToInstance(ResumeDetailSaveDto, {
        expectedRevision: 0,
        title: 'Synthetic detail',
        content: 'Detail body',
        visibility: 'public',
        dependencies: [],
      }),
    );
    await writer.curateData(
      curation(0, 0, {
        title: '첫 불렛',
        titleEn: 'First bullet',
        shortTextEn: 'English 0 line one\nEnglish 0 line two',
        detailSlug: 'synthetic-detail',
      }),
    );
    await writer.curateData(curation(1, 0, { title: '둘째 불렛' }));
    expect(await bulletRow(0)).toMatchObject({
      revision: 1,
      status: 'ready',
      curation_revision: 1,
      title: '첫 불렛',
      title_en: 'First bullet',
      title_ja: null,
      short_text_en: 'English 0 line one\nEnglish 0 line two',
      short_text_ja: null,
      detail_slug: 'synthetic-detail',
    });
  });

  it('공통 정보를 저장하면 공개 조회가 현재 불렛 문장으로 본문을 만든다', async () => {
    const saved = await writer.saveTemplate(
      'ko-KR',
      plainToInstance(ResumeTemplateSaveDto, {
        expectedRevision: 0,
        content: template,
      }),
    );
    expect(saved).toMatchObject({ locale: 'ko-KR', revision: 1 });
    expect(saved.content).toEqual(template);
    const document = await reader.getDocument('ko-KR', key);
    expect(document).toMatchObject({
      name: 'Synthetic Person',
      title: '조합 이력서',
      introduction: ['Synthetic intro'],
      key,
      locale: 'ko-KR',
      versionName: 'composition-r1',
    });
    expect(document.lastUpdated).toMatch(/^\d{4}\.\d{2}$/);
    expect(document.careers).toEqual([
      {
        id: 'pe-synthetic',
        company: 'Synthetic Co',
        period: '2024 - 2026',
        employmentType: '',
        role: 'Engineer',
        achievement: 'Synthetic description\n\n기술: TypeScript',
        projects: [
          {
            id: ids.bullets[0],
            title: '첫 불렛',
            fileRef: 'synthetic-detail',
            descriptions: [
              {
                subtitle: '',
                tasks: ['한국어 0 첫 줄', '한국어 0 둘째 줄'],
              },
            ],
          },
        ],
      },
    ]);
    expect(
      (await reader.getPreview('ko-KR', key)).details.map(({ slug }) => slug),
    ).toEqual(['synthetic-detail']);
  });

  it('불렛 문장과 조합을 고치면 다시 발행하지 않아도 공개 조회에 반영된다', async () => {
    const before = await reader.getDocument('ko-KR', key);
    await writer.curateData(
      curation(0, 1, { shortText: '고친 문장', shortTextEn: 'Edited line' }),
    );
    const after = await reader.getDocument('ko-KR', key);
    expect(after.careers[0].projects[0].descriptions[0].tasks).toEqual([
      '고친 문장',
    ]);
    expect(after.contentHash).not.toBe(before.contentHash);
    expect(after.versionId).not.toBe(before.versionId);

    const saved = await writer.saveComposition(
      key,
      composition(1, [ids.bullets[1], ids.bullets[0], ids.bullets[2]], {
        roles: { synthetic: 'Lead' },
      }),
    );
    expect(saved).toMatchObject({ revision: 2, roles: { synthetic: 'Lead' } });
    // 셋째 불렛은 제목과 이력서용 문장이 없어 본문에 싣지 않는다.
    expect((await tasks()).map(({ id }) => id)).toEqual([
      ids.bullets[1],
      ids.bullets[0],
    ]);
    const document = await reader.getDocument('ko-KR', key);
    expect(document.careers[0].role).toBe('Lead');
    expect(document.versionName).toBe('composition-r2');
    expect(await writer.listCompositions()).toEqual([saved]);
  });

  it('한국어 문장을 바꾸면서 번역을 보내지 않으면 그 번역을 비운다', async () => {
    await writer.curateData(curation(0, 2, { shortText: '다시 고친 문장' }));
    expect(await bulletRow(0)).toMatchObject({
      short_text: '다시 고친 문장',
      short_text_en: null,
      // 제목은 그대로라 제목 번역은 남는다.
      title: '첫 불렛',
      title_en: 'First bullet',
      detail_slug: 'synthetic-detail',
    });
    await writer.curateData(curation(0, 3, { title: '바꾼 제목' }));
    expect(await bulletRow(0)).toMatchObject({
      title: '바꾼 제목',
      title_en: null,
    });
  });

  it.each([
    [{ shortTextEn: 'only one line' }],
    [{ shortText: null, shortTextJa: '一行' }],
    [{ title: null, titleEn: 'Title' }],
  ])('한국어와 맞지 않는 번역 %j는 저장하지 않는다', async (fields) => {
    const before = await bulletRow(1);
    await expect(
      writer.curateData(curation(1, 1, fields)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(await bulletRow(1)).toEqual(before);
  });

  it('그 언어의 공통 정보와 번역이 있는 불렛만 다른 언어 본문에 싣는다', async () => {
    await writer.saveVersion(
      plainToInstance(ResumeVersionSaveDto, {
        key,
        kind: 'base',
        track: 'product-engineer',
        locale: 'en-US',
        visibility: 'public',
        expectedRevision: 0,
        expectedCurrentVersionId: null,
        versionName: 'v1',
        content: { ...snapshot, name: 'English Snapshot' },
        dependencies: [],
      }),
    );
    // 영어 공통 정보가 없으면 저장된 영어 버전을 쓴다.
    expect((await reader.getDocument('en-US', key)).name).toBe(
      'English Snapshot',
    );
    await writer.saveTemplate(
      'en-US',
      plainToInstance(ResumeTemplateSaveDto, {
        expectedRevision: 0,
        content: { ...template, titles: { pe: 'Composed resume' } },
      }),
    );
    await writer.curateData(
      curation(0, 4, {
        shortText: '다시 고친 문장',
        title: '바꾼 제목',
        titleEn: 'Changed title',
        shortTextEn: 'Edited again',
      }),
    );
    const document = await reader.getDocument('en-US', key);
    expect(document.title).toBe('Composed resume');
    expect(document.careers[0].achievement).toBe(
      'Synthetic description\n\nTech: TypeScript',
    );
    expect(await tasks('en-US')).toEqual([
      {
        id: ids.bullets[0],
        title: 'Changed title',
        fileRef: 'synthetic-detail',
        tasks: ['Edited again'],
      },
    ]);
  });

  it('공개할 수 없게 된 불렛과 비공개 상세 연결은 본문에서 뺀다', async () => {
    await db.query(
      "UPDATE career_bullets SET status='needs_review' WHERE id=$1",
      [ids.bullets[1]],
    );
    await writer.saveDetail(
      'synthetic-detail',
      plainToInstance(ResumeDetailSaveDto, {
        expectedRevision: 1,
        title: 'Synthetic detail',
        content: 'Detail body',
        visibility: 'private',
        dependencies: [],
      }),
    );
    expect(await tasks()).toEqual([
      {
        id: ids.bullets[0],
        title: '바꾼 제목',
        fileRef: undefined,
        tasks: ['다시 고친 문장'],
      },
    ]);
    await expect(reader.getPreview('ko-KR', key)).resolves.toMatchObject({
      details: [],
    });
  });

  it('조합과 공통 정보는 revision이 맞을 때만 바뀐다', async () => {
    await expect(
      writer.saveComposition(key, composition(1, [ids.bullets[0]])),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      writer.saveComposition(key, composition(0, [ids.bullets[0]])),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      writer.saveComposition('other', composition(1, [ids.bullets[0]])),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      writer.saveComposition(key, composition(2, [randomUUID()])),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      writer.saveTemplate(
        'ko-KR',
        plainToInstance(ResumeTemplateSaveDto, {
          expectedRevision: 0,
          content: template,
        }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect((await writer.listCompositions())[0].revision).toBe(2);
    expect(
      (await writer.listTemplates()).map(({ locale, revision }) => [
        locale,
        revision,
      ]),
    ).toEqual([
      ['en-US', 1],
      ['ko-KR', 1],
    ]);
  });

  it.each([
    [ResumeCompositionSaveDto, { bullets: { synthetic: ['not-a-uuid'] } }],
    [ResumeCompositionSaveDto, { bullets: { Synthetic: [] } }],
    [ResumeCompositionSaveDto, { bullets: [] }],
    [ResumeCompositionSaveDto, { profile: 'be' }],
    [ResumeCompositionSaveDto, { roles: { synthetic: ' ' } }],
    [ResumeTemplateSaveDto, { content: { name: 'No intro', companies: [] } }],
    [ResumeTemplateSaveDto, { content: [] }],
  ])('%p 입력 %j는 검증에서 거부한다', async (dto, fields) => {
    const valid =
      dto === ResumeCompositionSaveDto
        ? { ...composition(0, [ids.bullets[0]]) }
        : { expectedRevision: 0, content: template };
    expect(await validate(plainToInstance(dto, valid))).toHaveLength(0);
    expect(
      await validate(plainToInstance(dto, { ...valid, ...fields })),
    ).not.toHaveLength(0);
    const duplicated = composition(0, [ids.bullets[0], ids.bullets[0]]);
    expect(await validate(duplicated)).not.toHaveLength(0);
  });

  it('비공개 문서는 조합이 있어도 공개 조회에 나오지 않는다', async () => {
    const [resume] = (await writer.listResumes()).filter(
      (row) => row.key === key && row.locale === 'ko-KR',
    );
    await writer.setVisibility(resume.id, {
      expectedRevision: resume.revision,
      visibility: 'private',
    });
    await expect(reader.getDocument('ko-KR', key)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('down은 추가한 테이블과 컬럼만 되돌리고 저장된 버전 조회로 돌아간다', async () => {
    await run('down');
    const columns = await db.query<{ column_name: string }[]>(
      'SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2',
      [schemaName, 'career_bullets'],
    );
    const names = columns.map(({ column_name }) => column_name);
    expect(names).toEqual(expect.arrayContaining(['short_text', 'text']));
    expect(names).not.toEqual(
      expect.arrayContaining(['title', 'short_text_en', 'detail_slug']),
    );
    const tables = await db.query<{ table_name: string }[]>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema=$1 AND table_name LIKE 'resume_%'",
      [schemaName],
    );
    expect(tables.map(({ table_name }) => table_name)).not.toEqual(
      expect.arrayContaining(['resume_compositions', 'resume_templates']),
    );
    await run('up');
  });
});
