import type { QueryRunner } from 'typeorm';
import { AddResumeComposition1795250000003 } from './1795250000003-add-resume-composition';

describe('AddResumeComposition1795250000003', () => {
  const query = jest.fn<Promise<unknown>, [string]>();
  const runner = { query } as unknown as QueryRunner;
  beforeEach(() => query.mockReset().mockResolvedValue(undefined));

  it('불렛에 NULL 허용 제목·번역·상세 연결 컬럼을 더하고 조합·공통 정보 테이블을 만든다', async () => {
    await new AddResumeComposition1795250000003().up(runner);
    const [bullets, compositions, templates] = query.mock.calls.map(
      ([sql]) => sql,
    );
    expect(query).toHaveBeenCalledTimes(3);
    expect(bullets).toMatch(/^ALTER TABLE career_bullets\b/);
    for (const column of [
      'title',
      'title_en',
      'title_ja',
      'short_text_en',
      'short_text_ja',
    ])
      expect(bullets).toContain(`ADD COLUMN ${column} TEXT,`);
    expect(bullets).toContain(
      'ADD COLUMN detail_slug VARCHAR(160) REFERENCES resume_details(slug)',
    );
    // 기존 행은 NULL로 남아 CHECK를 그대로 통과해야 한다.
    expect(bullets).not.toMatch(/NOT NULL|DEFAULT/);
    expect(bullets).toContain(
      "short_text_en IS NULL OR (btrim(short_text_en) <> '' AND char_length(short_text_en) <= 1500)",
    );
    expect(bullets).not.toMatch(/\b(?:revision|status|visibility|text)\s*=/);
    expect(compositions).toMatch(/^CREATE TABLE resume_compositions\b/);
    expect(compositions).toContain("profile IN ('pe','fe')");
    expect(templates).toMatch(/^CREATE TABLE resume_templates\b/);
    expect(query.mock.calls.join('\n')).not.toMatch(
      /\b(?:INSERT INTO|UPDATE|DELETE FROM|TRUNCATE|DROP)\b/i,
    );
  });

  it('down은 추가한 테이블·제약·컬럼만 제거한다', async () => {
    await new AddResumeComposition1795250000003().down(runner);
    const sql = query.mock.calls.map(([statement]) => statement).join('\n');
    expect(sql.match(/DROP TABLE/g)).toHaveLength(2);
    expect(sql.match(/DROP CONSTRAINT/g)).toHaveLength(2);
    expect(sql.match(/DROP COLUMN/g)).toHaveLength(6);
    expect(sql).not.toMatch(
      /DROP COLUMN (?:revision|status|visibility|text|short_text|updated_at)\b/,
    );
    expect(sql).not.toMatch(/\b(?:INSERT INTO|UPDATE|DELETE FROM|TRUNCATE)\b/);
  });
});
