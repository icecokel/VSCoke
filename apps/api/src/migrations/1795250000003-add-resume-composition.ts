import type { MigrationInterface, QueryRunner } from 'typeorm';

// 이력서는 문장을 복사하지 않고 불렛 id만 가진다. 화면에 싣는 제목·문장은 불렛에 언어별로 두고,
// 기존 short_text를 한국어 문장으로 그대로 쓴다. 기존 행은 NULL로 남기며 내용 revision을 바꾸지 않는다.
const text = (column: string, limit: number): string =>
  `(${column} IS NULL OR (btrim(${column}) <> '' AND char_length(${column}) <= ${limit}))`;
const bulletColumns = `ALTER TABLE career_bullets
 ADD COLUMN title TEXT,
 ADD COLUMN title_en TEXT,
 ADD COLUMN title_ja TEXT,
 ADD COLUMN short_text_en TEXT,
 ADD COLUMN short_text_ja TEXT,
 ADD COLUMN detail_slug VARCHAR(160) REFERENCES resume_details(slug),
 ADD CONSTRAINT career_bullets_title_check CHECK (${['title', 'title_en', 'title_ja'].map((column) => text(column, 200)).join(' AND ')}),
 ADD CONSTRAINT career_bullets_short_text_locale_check CHECK (${['short_text_en', 'short_text_ja'].map((column) => text(column, 1500)).join(' AND ')})`;
const compositionTable = `CREATE TABLE resume_compositions (
 key VARCHAR(80) PRIMARY KEY CHECK (key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name TEXT NOT NULL CHECK (btrim(name) <> ''),
 title TEXT NOT NULL CHECK (btrim(title) <> ''),
 profile TEXT NOT NULL CHECK (profile IN ('pe','fe')),
 roles JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(roles) = 'object'),
 bullets JSONB NOT NULL CHECK (jsonb_typeof(bullets) = 'object'),
 revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
const templateTable = `CREATE TABLE resume_templates (
 locale VARCHAR(5) PRIMARY KEY CHECK (locale IN ('ko-KR','en-US','ja-JP')),
 content JSONB NOT NULL CHECK (jsonb_typeof(content) = 'object'),
 revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

export class AddResumeComposition1795250000003 implements MigrationInterface {
  name = 'AddResumeComposition1795250000003';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(bulletColumns);
    await queryRunner.query(compositionTable);
    await queryRunner.query(templateTable);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE resume_templates');
    await queryRunner.query('DROP TABLE resume_compositions');
    await queryRunner.query(`ALTER TABLE career_bullets
 DROP CONSTRAINT career_bullets_short_text_locale_check,
 DROP CONSTRAINT career_bullets_title_check,
 DROP COLUMN detail_slug,
 DROP COLUMN short_text_ja,
 DROP COLUMN short_text_en,
 DROP COLUMN title_ja,
 DROP COLUMN title_en,
 DROP COLUMN title`);
  }
}
