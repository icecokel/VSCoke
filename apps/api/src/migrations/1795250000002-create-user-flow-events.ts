import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserFlowEvents1795250000002 implements MigrationInterface {
  name = 'CreateUserFlowEvents1795250000002';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "user_flow_events" (
      "eventId" uuid PRIMARY KEY,
      "visitorId" uuid NOT NULL,
      "sessionId" uuid NOT NULL,
      "sequence" integer NOT NULL CHECK ("sequence" BETWEEN 0 AND 100000),
      "eventType" varchar(32) NOT NULL CHECK ("eventType" IN (
        'session_start', 'page_leave', 'page_hidden', 'click', 'error',
        'page_view', 'chat_submitted', 'chat_completed', 'chat_failed',
        'game_started', 'game_completed', 'search_used', 'share_clicked'
      )),
      "path" varchar(200) NOT NULL,
      "target" varchar(120),
      "label" varchar(80),
      "durationMs" integer CHECK ("durationMs" BETWEEN 0 AND 3600000),
      "scrollDepth" smallint CHECK ("scrollDepth" BETWEEN 0 AND 100),
      "referrerHost" varchar(100),
      "deviceType" varchar(16) CHECK ("deviceType" IN (
        'mobile', 'tablet', 'desktop'
      )),
      "occurredAt" timestamptz NOT NULL,
      "createdAt" timestamptz NOT NULL DEFAULT now()
    )`);
    await queryRunner.query(`CREATE INDEX "IDX_user_flow_events_session"
      ON "user_flow_events" ("sessionId", "sequence")`);
    await queryRunner.query(`CREATE INDEX "IDX_user_flow_events_occurred_at"
      ON "user_flow_events" ("occurredAt")`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "user_flow_events"');
  }
}
