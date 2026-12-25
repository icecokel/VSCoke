import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import {
  publicBulletCondition,
  publicDependencyCondition,
} from '../career-data/career-data-publication';
import { careerContentHash } from '../career-data/career-content-hash';
import {
  assembleResume,
  parseResumeTemplate,
  type CompositionBullet,
  type ResumeComposition,
  type ResumeTemplate,
} from './resume-composition';
import type {
  ResumeContentDto,
  ResumeDetailDto,
  ResumeDetailSummaryDto,
  ResumeDocumentDto,
  ResumeLocale,
  ResumePreviewDto,
} from './resume.dto';

type DetailRow = {
  slug: string;
  title: string;
  start_date: string | null;
  end_date: string | null;
  content: string;
};
type ComposedRow = ResumeComposition & {
  id: string;
  revision: number;
  changed_at: Date;
};
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// 언어별 불렛 컬럼. 한국어는 기존 title·short_text를 쓴다.
const bulletColumns: Record<ResumeLocale, { title: string; short: string }> = {
  'ko-KR': { title: 'title', short: 'short_text' },
  'en-US': { title: 'title_en', short: 'short_text_en' },
  'ja-JP': { title: 'title_ja', short: 'short_text_ja' },
};
const publicDetailCondition = `EXISTS (SELECT 1 FROM resume_details detail WHERE detail.slug=b.detail_slug AND detail.deleted_at IS NULL AND detail.visibility='public' AND ${publicDependencyCondition('d.detail_slug=detail.slug AND d.detail_revision=detail.revision')})`;

@Injectable()
export class ResumeService {
  constructor(private readonly dataSource: DataSource) {}

  // 조합과 그 언어의 공통 정보가 있으면 저장된 본문 대신 현재 불렛 문장으로 본문을 만든다.
  // 불렛을 고치면 다시 발행하지 않아도 이 응답에 바로 반영된다.
  private async compose(
    locale: ResumeLocale,
    row: ComposedRow,
    template: ResumeTemplate,
    manager: EntityManager,
  ): Promise<ResumeDocumentDto> {
    const composition = {
      key: row.key,
      title: row.title,
      profile: row.profile,
      roles: row.roles,
      bullets: row.bullets,
    };
    const ids = Object.values(composition.bullets)
      .flat()
      .filter((id) => typeof id === 'string' && uuidPattern.test(id));
    const { title, short } = bulletColumns[locale];
    // 비공개·검토 중이거나 이 언어의 문장이 없는 불렛은 본문에서 뺀다.
    const bullets = await manager.query<
      (CompositionBullet & { changed_at: Date })[]
    >(
      `SELECT b.id,b.${title} AS title,b.${short} AS "shortText",e.project,CASE WHEN ${publicDetailCondition} THEN b.detail_slug END AS "detailSlug",GREATEST(b.updated_at,b.curated_at) AS changed_at FROM career_bullets b JOIN career_experiences e ON e.id=b.experience_id WHERE b.id=ANY($1::uuid[]) AND b.${title} IS NOT NULL AND b.${short} IS NOT NULL AND ${publicBulletCondition('b.id')}`,
      [ids],
    );
    const changedAt = Math.max(
      row.changed_at.getTime(),
      ...bullets.map((bullet) => bullet.changed_at.getTime()),
    );
    const content = assembleResume({
      locale,
      composition,
      template,
      bullets,
      // 연월은 한국 시간 기준이다.
      lastUpdated: new Date(changedAt + 9 * 3600_000)
        .toISOString()
        .slice(0, 7)
        .replace('-', '.'),
    });
    const contentHash = careerContentHash(content);
    return {
      ...content,
      locale,
      documentId: row.id,
      key: row.key,
      // 저장된 버전이 아니라 조회 시점의 조합이다. 본문이 바뀌면 식별자도 바뀐다.
      versionId: `composition-${contentHash.slice(0, 16)}`,
      versionName: `composition-r${row.revision}`,
      contentHash,
    };
  }

  async getDocument(
    locale: ResumeLocale,
    key = 'pe',
    manager: EntityManager = this.dataSource.manager,
  ): Promise<ResumeDocumentDto> {
    const [row] = await manager.query<
      (ComposedRow & {
        locale: ResumeLocale;
        version_id: string | null;
        version_name: string;
        content_hash: string;
        content: ResumeContentDto;
        template: unknown;
      })[]
    >(
      `SELECT r.id,r.key,r.locale,v.id AS version_id,v.version_name,v.content_hash,v.content,c.title,c.profile,c.roles,c.bullets,c.revision,t.content AS template,GREATEST(c.updated_at,t.updated_at) AS changed_at FROM resumes r LEFT JOIN resume_versions v ON v.id=r.current_version_id AND v.resume_id=r.id AND v.deleted_at IS NULL AND ${publicDependencyCondition('d.resume_version_id=v.id')} LEFT JOIN resume_compositions c ON c.key=r.key LEFT JOIN resume_templates t ON t.locale=r.locale AND c.key IS NOT NULL WHERE r.key=$1 AND r.locale=$2 AND r.deleted_at IS NULL AND r.visibility='public'`,
      [key, locale],
    );
    const template = row && parseResumeTemplate(row.template);
    if (template) return this.compose(locale, row, template, manager);
    if (!row?.version_id)
      throw new NotFoundException('Resume document not found');
    return {
      ...row.content,
      locale: row.locale,
      documentId: row.id,
      key: row.key,
      versionId: row.version_id,
      versionName: row.version_name,
      contentHash: row.content_hash,
    };
  }

  async getDetails(): Promise<ResumeDetailSummaryDto[]> {
    const rows = await this.dataSource.query<DetailRow[]>(
      `SELECT slug,title,start_date,end_date FROM resume_details detail WHERE detail.deleted_at IS NULL AND visibility='public' AND ${publicDependencyCondition('d.detail_slug=detail.slug AND d.detail_revision=detail.revision')} ORDER BY slug ASC`,
    );
    return rows.map((row) => this.toSummary(row));
  }

  async getDetail(
    slug: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<ResumeDetailDto> {
    const [row] = await manager.query<DetailRow[]>(
      `SELECT slug,title,start_date,end_date,content FROM resume_details detail WHERE slug=$1 AND detail.deleted_at IS NULL AND visibility='public' AND ${publicDependencyCondition('d.detail_slug=detail.slug AND d.detail_revision=detail.revision')}`,
      [slug],
    );
    if (!row) throw new NotFoundException('Resume detail not found');
    return { ...this.toSummary(row), content: row.content };
  }

  getPreview(locale: ResumeLocale, key = 'pe'): Promise<ResumePreviewDto> {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      const document = await this.getDocument(locale, key, manager);
      const slugs = [
        ...new Set(
          [
            ...document.careers.flatMap((career) =>
              career.projects.map((project) => project.fileRef),
            ),
          ].filter((slug): slug is string => Boolean(slug)),
        ),
      ];
      const details: ResumeDetailDto[] = [];
      for (const slug of slugs) {
        try {
          details.push(await this.getDetail(slug, manager));
        } catch (error) {
          if (error instanceof NotFoundException)
            throw new ServiceUnavailableException(
              'Resume preview detail is unavailable',
            );
          throw error;
        }
      }
      return { document, details };
    });
  }

  private toSummary(row: DetailRow): ResumeDetailSummaryDto {
    return {
      slug: row.slug,
      title: row.title,
      ...(row.start_date === null ? {} : { startDate: row.start_date }),
      ...(row.end_date === null ? {} : { endDate: row.end_date }),
    };
  }
}
