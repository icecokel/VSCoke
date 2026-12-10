import type { DataSource } from 'typeorm';
import { UsageService } from './usage.service';
import type { UsageEventDto, UserFlowBatchDto } from './usage.dto';

const browserUserAgent =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const event: UsageEventDto = {
  eventId: 'a5fa93a9-5f91-44f0-9f6e-02e4360a1594',
  visitorId: 'b5fa93a9-5f91-44f0-9f6e-02e4360a1594',
  sessionId: 'c5fa93a9-5f91-44f0-9f6e-02e4360a1594',
  eventName: 'page_view',
  path: '/ko-KR/share/private-token',
};

describe('UsageService', () => {
  it('uses bound parameters, removes dynamic IDs, and ignores only eventId conflicts', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new UsageService({ query } as unknown as DataSource);
    await service.record(event);
    await service.record(event);
    expect(query).toHaveBeenCalledTimes(2);
    const [sql, parameters] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('ON CONFLICT ("eventId") DO NOTHING');
    expect(sql).not.toContain('private-token');
    expect(parameters).toEqual([
      event.eventId,
      event.visitorId,
      event.sessionId,
      event.eventName,
      '/ko-KR/share/:id',
      null,
      null,
    ]);
    expect(query.mock.calls[1]).toEqual(query.mock.calls[0]);
  });

  it('does not silently accept storage failures', async () => {
    const failure = new Error('database unavailable');
    const query = jest.fn().mockRejectedValue(failure);
    await expect(
      new UsageService({ query } as unknown as DataSource).record(event),
    ).rejects.toBe(failure);
  });

  it('rejects unsupported paths and invalid feature pairs without touching the database', async () => {
    const query = jest.fn();
    const service = new UsageService({ query } as unknown as DataSource);
    await expect(
      service.record({ ...event, path: '/ko-KR/private/secret' }),
    ).rejects.toThrow();
    await expect(
      service.record({ ...event, eventName: 'chat_failed', feature: 'wordle' }),
    ).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
  });

  it('stores a flow batch with one statement and derives the time from the server clock', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new UsageService({ query } as unknown as DataSource);
    const batch: UserFlowBatchDto = {
      visitorId: event.visitorId,
      sessionId: event.sessionId,
      events: [
        {
          eventId: event.eventId,
          sequence: 0,
          eventType: 'page_view',
          path: '/ko-KR/share/private-token',
          ageMs: 1500,
        },
        {
          eventId: 'd5fa93a9-5f91-44f0-9f6e-02e4360a1594',
          sequence: 1,
          eventType: 'click',
          path: '/ko-KR/share/private-token',
          target: 'button:share-copy',
          label: 'person@example.com',
          ageMs: 0,
        },
      ],
    };
    await service.recordFlow(batch, browserUserAgent);
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, parameters] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('INSERT INTO "user_flow_events"');
    expect(sql).toContain('ON CONFLICT ("eventId") DO NOTHING');
    expect(sql).toContain('now() - make_interval(secs => event."ageMs"');
    expect(sql).not.toContain('private-token');
    expect(parameters.slice(0, 2)).toEqual([event.visitorId, event.sessionId]);
    const stored = JSON.parse(parameters[2] as string) as {
      path: string;
      label?: string;
    }[];
    expect(stored.map((row) => row.path)).toEqual([
      '/ko-KR/share/:id',
      '/ko-KR/share/:id',
    ]);
    // 개인정보로 보이는 문구는 브라우저가 보냈더라도 저장하지 않는다.
    expect(parameters[2]).not.toContain('person@example.com');
    expect(stored[1].label).toBeUndefined();

    // 검색 로봇과 헤드리스 브라우저의 묶음은 받되 저장하지 않는다.
    for (const userAgent of [undefined, 'Googlebot/2.1', 'HeadlessChrome']) {
      await service.recordFlow(batch, userAgent);
    }
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('rejects the whole flow batch when one event is invalid', async () => {
    const query = jest.fn();
    const service = new UsageService({ query } as unknown as DataSource);
    const valid = {
      eventId: event.eventId,
      sequence: 0,
      eventType: 'page_view' as const,
      path: '/ko-KR',
      ageMs: 0,
    };
    for (const invalid of [
      { ...valid, eventType: 'click' as const },
      { ...valid, path: '/ko-KR/private/secret' },
    ]) {
      await expect(
        service.recordFlow(
          {
            visitorId: event.visitorId,
            sessionId: event.sessionId,
            events: [valid, invalid],
          },
          browserUserAgent,
        ),
      ).rejects.toThrow();
    }
    expect(query).not.toHaveBeenCalled();
  });

  it('aggregates one consistent snapshot with range-wide distinct counts and KST days', async () => {
    const summary = {
      totals: { events: 3, visitors: 1, sessions: 2, pageViews: 2 },
      daily: [
        {
          date: '2026-10-01',
          events: 2,
          visitors: 1,
          sessions: 1,
          pageViews: 1,
        },
        {
          date: '2026-10-02',
          events: 1,
          visitors: 1,
          sessions: 1,
          pageViews: 1,
        },
      ],
      paths: [],
      features: [],
      events: [],
    };
    const query = jest.fn().mockResolvedValue([{ summary }]);
    const result = await new UsageService({
      query,
    } as unknown as DataSource).summarize({
      from: '2026-10-01',
      to: '2026-10-03',
    });
    expect(result).toEqual({
      from: '2026-10-01',
      to: '2026-10-03',
      timezone: 'Asia/Seoul',
      ...summary,
    });
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, parameters] = query.mock.calls[0] as [string, Date[]];
    expect(parameters).toEqual([
      new Date('2026-09-30T15:00:00Z'),
      new Date('2026-10-02T15:00:00Z'),
    ]);
    expect(sql).toContain('"createdAt" >= $1 AND "createdAt" < $2');
    expect(sql).toContain("AT TIME ZONE 'Asia/Seoul'");
    expect(sql).toContain('count(DISTINCT "visitorId")');
    expect(sql).toMatch(
      /'totals',[\s\S]*count\(DISTINCT "visitorId"\)[\s\S]*FROM filtered/,
    );
    expect(sql.match(/LIMIT 100/g)).toHaveLength(3);
    expect(sql).toContain('json_agg(event_rows ORDER BY event_rows.events');
    expect(JSON.stringify(result)).not.toContain(event.visitorId);
  });

  it('validates the range before querying', async () => {
    const query = jest.fn();
    await expect(
      new UsageService({ query } as unknown as DataSource).summarize({
        from: '2026-10-01',
        to: '2026-10-01',
      }),
    ).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
  });
});
