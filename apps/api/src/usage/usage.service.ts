import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  UsageEventDto,
  UsageSummaryDto,
  UsageSummaryQueryDto,
  UserFlowBatchDto,
} from './usage.dto';
import {
  getUsageDateRange,
  isAutomatedUserAgent,
  normalizeUsagePath,
  sanitizeUserFlowLabel,
  validateUsageFeature,
  validateUserFlowEvent,
} from './usage-validation';

@Injectable()
export class UsageService {
  constructor(private readonly dataSource: DataSource) {}

  async record(event: UsageEventDto): Promise<void> {
    validateUsageFeature(event);
    const path = normalizeUsagePath(event.path);
    await this.dataSource.query(
      `INSERT INTO "usage_events"
        ("eventId", "visitorId", "sessionId", "eventName", "path", "feature", "durationMs")
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT ("eventId") DO NOTHING`,
      [
        event.eventId,
        event.visitorId,
        event.sessionId,
        event.eventName,
        path,
        event.feature ?? null,
        event.durationMs ?? null,
      ],
    );
  }

  async recordFlow(
    batch: UserFlowBatchDto,
    userAgent: string | undefined,
  ): Promise<void> {
    const events = batch.events.map((event) => {
      validateUserFlowEvent(event);
      return {
        ...event,
        path: normalizeUsagePath(event.path),
        label: sanitizeUserFlowLabel(event.label),
      };
    });
    // 형식 검증은 사람과 같게 하되, 자동화 도구의 방문은 흐름 로그에 섞지 않는다.
    if (isAutomatedUserAgent(userAgent)) return;
    // 묶음을 한 문장으로 넣어 이벤트 수만큼 왕복하지 않는다. 발생 시각은 브라우저 시계 대신
    // 서버 시각에서 경과 시간을 빼서 구한다.
    await this.dataSource.query(
      `INSERT INTO "user_flow_events"
        ("eventId", "visitorId", "sessionId", "sequence", "eventType", "path",
         "target", "label", "durationMs", "scrollDepth", "referrerHost",
         "deviceType", "occurredAt")
       SELECT event."eventId", $1, $2, event."sequence", event."eventType",
         event."path", event."target", event."label", event."durationMs",
         event."scrollDepth", event."referrerHost", event."deviceType",
         now() - make_interval(secs => event."ageMs" / 1000.0)
       FROM jsonb_to_recordset($3::jsonb) AS event(
         "eventId" uuid, "sequence" integer, "eventType" text, "path" text,
         "target" text, "label" text, "durationMs" integer,
         "scrollDepth" integer, "referrerHost" text, "deviceType" text,
         "ageMs" integer
       )
       ON CONFLICT ("eventId") DO NOTHING`,
      [batch.visitorId, batch.sessionId, JSON.stringify(events)],
    );
  }

  async summarize(query: UsageSummaryQueryDto): Promise<UsageSummaryDto> {
    const range = getUsageDateRange(query);
    const [row] = await this.dataSource.query<
      { summary: Omit<UsageSummaryDto, 'from' | 'to' | 'timezone'> }[]
    >(
      `WITH filtered AS MATERIALIZED (
        SELECT * FROM "usage_events" WHERE "createdAt" >= $1 AND "createdAt" < $2
      ), daily AS (
        SELECT to_char("createdAt" AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS date,
          count(*) AS events, count(DISTINCT "visitorId") AS visitors,
          count(DISTINCT "sessionId") AS sessions,
          count(*) FILTER (WHERE "eventName" = 'page_view') AS "pageViews"
        FROM filtered GROUP BY date ORDER BY date
      ), paths AS (
        SELECT path AS value, count(*) AS events,
          count(DISTINCT "visitorId") AS visitors, count(DISTINCT "sessionId") AS sessions
        FROM filtered GROUP BY path ORDER BY events DESC, value LIMIT 100
      ), features AS (
        SELECT feature AS value, count(*) AS events,
          count(DISTINCT "visitorId") AS visitors, count(DISTINCT "sessionId") AS sessions
        FROM filtered WHERE feature IS NOT NULL
        GROUP BY feature ORDER BY events DESC, value LIMIT 100
      ), events AS (
        SELECT "eventName" AS value, count(*) AS events,
          count(DISTINCT "visitorId") AS visitors, count(DISTINCT "sessionId") AS sessions
        FROM filtered GROUP BY "eventName" ORDER BY events DESC, value LIMIT 100
      )
      SELECT json_build_object(
        'totals', (SELECT json_build_object(
          'events', count(*), 'visitors', count(DISTINCT "visitorId"),
          'sessions', count(DISTINCT "sessionId"),
          'pageViews', count(*) FILTER (WHERE "eventName" = 'page_view')
        ) FROM filtered),
        'daily', COALESCE((SELECT json_agg(daily ORDER BY date) FROM daily), '[]'::json),
        'paths', COALESCE((SELECT json_agg(paths ORDER BY events DESC, value) FROM paths), '[]'::json),
        'features', COALESCE((SELECT json_agg(features ORDER BY events DESC, value) FROM features), '[]'::json),
        'events', COALESCE((SELECT json_agg(event_rows ORDER BY event_rows.events DESC, event_rows.value) FROM events AS event_rows), '[]'::json)
      ) AS summary`,
      [range.from, range.to],
    );
    return {
      from: query.from,
      to: query.to,
      timezone: 'Asia/Seoul',
      ...row.summary,
    };
  }
}
