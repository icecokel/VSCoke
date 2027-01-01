import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  createResumeImportManifest,
  loadResumeSourceItemsFromEntry,
} from './resume-source-item-loader';
import { RESUME_RAG_RETRIEVED_CHUNK_MAX_CHARS } from '../resume-rag.config';

const repoRoot = resolve(__dirname, '../../../../..');

describe('resume source item loader', () => {
  it('공개 로우데이터를 coverage 기록과 같은 개수의 검색 가능한 개별 근거로 읽는다', () => {
    const entry = createResumeImportManifest({ repoRoot }).find(
      (source) => source.id === 'app:resume-raw-data',
    );
    if (!entry) throw new Error('공개 로우데이터 manifest가 없음');
    const coverage = JSON.parse(
      readFileSync(
        join(repoRoot, 'docs/resume-raw-data-coverage.json'),
        'utf8',
      ),
    ) as { recordCount: number };

    const items = loadResumeSourceItemsFromEntry(entry);
    expect(items).toHaveLength(coverage.recordCount);
    expect(new Set(items.map((item) => item.sourceKey)).size).toBe(
      items.length,
    );
    for (const item of items) {
      expect(item).toMatchObject({
        status: 'active',
        visibility: 'public',
        vectorize: true,
        sourceType: 'app_resume',
        itemType: 'raw_career_evidence',
      });
      expect(item.bodyText).toContain('원본 기준일:');
      expect(item.bodyText).toContain('확인 한계:');
      expect(item.bodyText).toContain('원본: `docs/raw/');
      expect(item.bodyText.length).toBeLessThanOrEqual(
        RESUME_RAG_RETRIEVED_CHUNK_MAX_CHARS,
      );
      // 이메일은 로더가 이미 거부(status: 'rejected')하므로 로컬 절대 경로만 검사한다.
      expect(item.bodyText).not.toMatch(/\/(?:Users|home)\//);
      expect(item.title).not.toContain('Collaborator context:');
    }
  });

  it('모든 공개 상세 문서를 누락 없이 활성 검색 원본으로 읽는다', () => {
    const detailPath = join(repoRoot, 'apps/web/resume-detail');
    const entries = createResumeImportManifest({ repoRoot }).filter(
      (entry) => entry.itemType === 'public_resume_detail',
    );
    expect(entries.map((entry) => entry.path).sort()).toEqual(
      readdirSync(detailPath)
        .filter((file) => file.endsWith('.mdx'))
        .map((file) => join(detailPath, file))
        .sort(),
    );
    for (const entry of entries) {
      const items = loadResumeSourceItemsFromEntry(entry);
      expect(items.length).toBeGreaterThan(0);
      expect(new Set(items.map((item) => item.sourceKey)).size).toBe(
        items.length,
      );
      expect(
        items.every((item) => item.status === 'active' && item.vectorize),
      ).toBe(true);
    }
  });

  it('builds an explicit manifest without whole-workspace ingestion', () => {
    const manifest = createResumeImportManifest({
      repoRoot: '/repo',
      resumeWorkspaceRoot: '/resume',
    });

    expect(manifest.length).toBeGreaterThan(0);
    expect(manifest.every((entry) => entry.path.includes('*'))).toBe(false);
    expect(manifest).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceType: 'app_resume',
          vectorize: true,
          visibility: 'public',
        }),
        expect.objectContaining({
          path: join('/resume', 'docs/base-resume-final-v62-2026-08-12.md'),
          itemType: 'final_resume_section',
          vectorize: true,
          visibility: 'public',
        }),
        expect.objectContaining({
          path: join(
            '/resume',
            'docs/career-experience-category-raw-data-v5-2026-08-02.md',
          ),
          itemType: 'raw_career_evidence',
          vectorize: true,
          visibility: 'public',
          metadata: { version: 'supporting', fidelity: 'raw-section' },
        }),
      ]),
    );
    const appResume = manifest.find(
      (entry) => entry.sourceType === 'app_resume',
    );
    expect(appResume?.sourcePath).toMatch(/^apps\/web\//);

    const currentResume = manifest.find((entry) =>
      entry.path.endsWith('base-resume-final-v62-2026-08-12.md'),
    );
    expect(currentResume?.metadata.version).toBe('current');
    const supersededSources = manifest.filter((entry) =>
      [
        'base-resume-final-v35-2026-07-13.md',
        'public-resume-rag-source-v1-2026-07-13.md',
        'public-resume-rag-source-v2-2026-08-08.md',
      ].some((fileName) => entry.path.endsWith(fileName)),
    );
    expect(supersededSources).toHaveLength(3);
    expect(
      supersededSources.every(
        (entry) => entry.status === 'superseded' && entry.vectorize === false,
      ),
    ).toBe(true);
    expect(
      manifest.some((entry) =>
        entry.path.endsWith('base-resume-final-v22-r15-2026-07-01.md'),
      ),
    ).toBe(false);
  });

  it('splits markdown headings into source items with stable metadata', () => {
    const dir = mkdtempSync(join(tmpdir(), 'resume-rag-loader-'));
    const filePath = join(dir, 'source.md');
    writeFileSync(
      filePath,
      [
        '---',
        'title: Hidden',
        '---',
        '# Resume',
        'Intro',
        '## Project A',
        'A body',
        '## Project B',
        'B body',
      ].join('\n'),
    );

    const items = loadResumeSourceItemsFromEntry({
      id: 'test:source',
      path: filePath,
      sourcePath: 'fixtures/source.md',
      parser: 'markdown',
      sourceType: 'resume_workspace',
      itemType: 'final_resume_section',
      title: 'Resume',
      status: 'active',
      visibility: 'private',
      vectorize: true,
      metadata: { version: 'current' },
    });

    expect(items).toHaveLength(2);
    expect(items[0]).toEqual(
      expect.objectContaining({
        sourcePath: 'fixtures/source.md',
        sourceKey: 'test:source#project-a',
        title: 'Project A',
        vectorize: true,
        visibility: 'private',
      }),
    );
    expect(items[0]?.metadata).toEqual(
      expect.objectContaining({
        sectionPath: 'Project A',
        version: 'current',
      }),
    );
    expect(items[0].bodyText).not.toContain('title: Hidden');
  });

  it('공개 이력 상세는 문서명과 섹션명을 검색 본문에 포함한다', () => {
    const dir = mkdtempSync(join(tmpdir(), 'resume-rag-loader-'));
    const filePath = join(dir, 'public-detail.mdx');
    writeFileSync(
      filePath,
      [
        '---',
        'title: "오프리메드 - 의료·임상 분석 제품"',
        '---',
        '## 기술',
        'Next.js, React',
      ].join('\n'),
    );

    const [item] = loadResumeSourceItemsFromEntry({
      id: 'app-resume-detail:oprimed',
      path: filePath,
      sourcePath: 'apps/web/resume-detail/oprimed.mdx',
      parser: 'markdown',
      sourceType: 'app_resume',
      itemType: 'public_resume_detail',
      title: 'Oprimed detail',
      status: 'active',
      visibility: 'public',
      vectorize: true,
      metadata: {},
    });

    expect(item.bodyText).toBe(
      '오프리메드 - 의료·임상 분석 제품\n\n기술\n\nNext.js, React',
    );
    expect(item.metadata).toEqual(
      expect.objectContaining({
        documentTitle: '오프리메드 - 의료·임상 분석 제품',
        sectionPath: '기술',
      }),
    );
    expect(item.bodyText).not.toContain('title:');
  });

  it('keeps raw markdown section text unchanged', () => {
    const dir = mkdtempSync(join(tmpdir(), 'resume-rag-loader-'));
    const filePath = join(dir, 'raw-source.md');
    writeFileSync(
      filePath,
      ['# Raw', '## Experience', '원문 문장', '', '- 원문 bullet'].join('\n'),
    );

    const [item] = loadResumeSourceItemsFromEntry({
      id: 'test:raw-source',
      path: filePath,
      sourcePath: 'fixtures/raw-source.md',
      parser: 'markdown',
      sourceType: 'resume_workspace',
      itemType: 'raw_career_evidence',
      title: 'Raw source',
      status: 'active',
      visibility: 'public',
      vectorize: true,
      metadata: { fidelity: 'raw-section' },
    });

    expect(item.bodyText).toBe('원문 문장\n\n- 원문 bullet');
  });

  it('rejects source items containing direct contact data', () => {
    const dir = mkdtempSync(join(tmpdir(), 'resume-rag-loader-'));
    const filePath = join(dir, 'source.md');
    writeFileSync(filePath, '## Contact\nemail me at person@example.com');

    const items = loadResumeSourceItemsFromEntry({
      id: 'test:contact',
      path: filePath,
      sourcePath: 'fixtures/contact.md',
      parser: 'markdown',
      sourceType: 'resume_workspace',
      itemType: 'strategy_section',
      title: 'Contact',
      status: 'active',
      visibility: 'private',
      vectorize: true,
      metadata: {},
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toEqual(
      expect.objectContaining({
        vectorize: false,
        status: 'rejected',
      }),
    );
    expect(items[0]?.metadata.rejectionReason).toContain('email');
  });
});
