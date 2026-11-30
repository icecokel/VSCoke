import type { MigrationInterface, QueryRunner } from 'typeorm';

// text는 상세 원문(RAG 원문·내용 revision의 기준)으로 두고, 이력서에 싣는 짧은 문장만
// 따로 둔다. 기존 행은 NULL로 남기며 내용·상태·공개 범위·사실 연결을 바꾸지 않는다.
const shortTextColumn = `ALTER TABLE career_bullets
 ADD COLUMN short_text TEXT,
 ADD CONSTRAINT career_bullets_short_text_check CHECK (short_text IS NULL OR (btrim(short_text) <> '' AND char_length(short_text) <= 500))`;

export class AddCareerBulletShortText1795250000001 implements MigrationInterface {
  name = 'AddCareerBulletShortText1795250000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(shortTextColumn);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE career_bullets
 DROP CONSTRAINT career_bullets_short_text_check,
 DROP COLUMN short_text`);
  }
}
