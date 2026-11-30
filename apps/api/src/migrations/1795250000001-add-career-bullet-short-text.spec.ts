import type { QueryRunner } from 'typeorm';
import { AddCareerBulletShortText1795250000001 } from './1795250000001-add-career-bullet-short-text';

describe('AddCareerBulletShortText1795250000001', () => {
  const query = jest.fn<Promise<unknown>, [string]>();
  const runner = { query } as unknown as QueryRunner;
  beforeEach(() => query.mockReset().mockResolvedValue(undefined));

  it('불렛에 NULL 허용 짧은 문장 컬럼과 길이 제약만 추가한다', async () => {
    await new AddCareerBulletShortText1795250000001().up(runner);
    const statements = query.mock.calls.map(([sql]) => sql);
    expect(statements).toHaveLength(1);
    const [sql] = statements;
    expect(sql).toMatch(/^ALTER TABLE career_bullets\b/);
    expect(sql).not.toMatch(
      /\b(?:INSERT INTO|UPDATE|DELETE FROM|TRUNCATE|DROP)\b/i,
    );
    // 기존 행은 NULL로 남아 CHECK를 그대로 통과해야 한다.
    expect(sql).toContain('ADD COLUMN short_text TEXT,');
    expect(sql).not.toMatch(/short_text TEXT NOT NULL|DEFAULT/);
    expect(sql).toContain(
      "short_text IS NULL OR (btrim(short_text) <> '' AND char_length(short_text) <= 500)",
    );
    expect(sql).not.toMatch(/\b(?:revision|status|visibility|text)\s*=/);
  });

  it('down은 추가한 제약과 컬럼만 제거한다', async () => {
    await new AddCareerBulletShortText1795250000001().down(runner);
    const sql = query.mock.calls.map(([statement]) => statement).join('\n');
    expect(sql.match(/DROP CONSTRAINT/g)).toHaveLength(1);
    expect(sql.match(/DROP COLUMN/g)).toHaveLength(1);
    expect(sql).toContain('DROP COLUMN short_text');
    expect(sql).not.toMatch(
      /DROP COLUMN (?:revision|status|visibility|text|updated_at)\b/,
    );
    expect(sql).not.toMatch(/\b(?:INSERT INTO|UPDATE|DELETE FROM|TRUNCATE)\b/);
  });
});
