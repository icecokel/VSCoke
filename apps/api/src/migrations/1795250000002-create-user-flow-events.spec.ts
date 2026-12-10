import type { QueryRunner } from 'typeorm';
import { USER_FLOW_EVENT_TYPES } from '../usage/usage.dto';
import { CreateUserFlowEvents1795250000002 } from './1795250000002-create-user-flow-events';

describe('CreateUserFlowEvents1795250000002', () => {
  it('creates bounded anonymous fields, deduplication and timeline indexes', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await new CreateUserFlowEvents1795250000002().up({
      query,
    } as unknown as QueryRunner);
    const sql = query.mock.calls.flat().join('\n');
    expect(sql).toContain('"eventId" uuid PRIMARY KEY');
    expect(sql).toContain('"occurredAt" timestamptz NOT NULL');
    expect(sql).toContain('"sequence" BETWEEN 0 AND 100000');
    expect(sql).toContain('"scrollDepth" BETWEEN 0 AND 100');
    expect(sql).toContain('ON "user_flow_events" ("sessionId", "sequence")');
    expect(sql).toContain('ON "user_flow_events" ("occurredAt")');
    expect(sql).not.toMatch(/"(?:email|ip|question|metadata|userId)"/);
    // API가 받는 이벤트 종류를 DB 제약이 거절하면 묶음 전체가 저장되지 않는다.
    for (const eventType of USER_FLOW_EVENT_TYPES) {
      expect(sql).toContain(`'${eventType}'`);
    }
  });

  it('can be reverted explicitly', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await new CreateUserFlowEvents1795250000002().down({
      query,
    } as unknown as QueryRunner);
    expect(query).toHaveBeenCalledWith('DROP TABLE "user_flow_events"');
  });
});
