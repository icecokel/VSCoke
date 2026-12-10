import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';
import type { UserFlowDeviceType, UserFlowEventType } from './usage.dto';

@Entity('user_flow_events')
@Index('IDX_user_flow_events_session', ['sessionId', 'sequence'])
@Index('IDX_user_flow_events_occurred_at', ['occurredAt'])
export class UserFlowEvent {
  @PrimaryColumn('uuid')
  eventId: string;

  @Column('uuid')
  visitorId: string;

  @Column('uuid')
  sessionId: string;

  @Column({ type: 'integer' })
  sequence: number;

  @Column({ type: 'varchar', length: 32 })
  eventType: UserFlowEventType;

  @Column({ type: 'varchar', length: 200 })
  path: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  target: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  label: string | null;

  @Column({ type: 'integer', nullable: true })
  durationMs: number | null;

  @Column({ type: 'smallint', nullable: true })
  scrollDepth: number | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  referrerHost: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  deviceType: UserFlowDeviceType | null;

  @Column({ type: 'timestamptz' })
  occurredAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
