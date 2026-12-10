import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const USAGE_EVENT_NAMES = [
  'page_view',
  'chat_submitted',
  'chat_completed',
  'chat_failed',
  'game_started',
  'game_completed',
  'search_used',
  'share_clicked',
] as const;
export type UsageEventName = (typeof USAGE_EVENT_NAMES)[number];

export const USAGE_FEATURES = [
  'main_chat',
  'resume_chat',
  'sky_drop',
  'wordle',
  'beat_jev',
  'site_search',
  'share',
] as const;
export type UsageFeature = (typeof USAGE_FEATURES)[number];

export class UsageEventDto {
  @ApiProperty({ format: 'uuid', description: '재전송 중복 제거용 UUID v4' })
  @IsUUID('4')
  eventId: string;

  @ApiProperty({
    format: 'uuid',
    description: '브라우저에서 생성한 익명 UUID v4',
  })
  @IsUUID('4')
  visitorId: string;

  @ApiProperty({ format: 'uuid', description: '방문 세션의 익명 UUID v4' })
  @IsUUID('4')
  sessionId: string;

  @ApiProperty({ enum: USAGE_EVENT_NAMES })
  @IsIn(USAGE_EVENT_NAMES)
  eventName: UsageEventName;

  @ApiProperty({
    example: '/ko-KR/game/wordle',
    maxLength: 200,
    description:
      '알려진 웹 경로만 허용. query/hash 금지, 동적 식별자는 서버에서 제거',
  })
  @IsString()
  @MaxLength(200)
  @Matches(/^\/[^?#]*$/)
  path: string;

  @ApiPropertyOptional({
    enum: USAGE_FEATURES,
    description: 'page_view 외에는 이벤트에 대응하는 기능이 필수',
  })
  @IsOptional()
  @IsIn(USAGE_FEATURES)
  feature?: UsageFeature;

  @ApiPropertyOptional({ minimum: 0, maximum: 3600000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600000)
  durationMs?: number;
}

// 흐름 로그는 집계 이벤트 전체에 화면 체류·클릭처럼 순서를 읽는 데 필요한 이벤트를 더한다.
export const USER_FLOW_EVENT_TYPES = [
  'session_start',
  'page_leave',
  'page_hidden',
  'click',
  'error',
  ...USAGE_EVENT_NAMES,
] as const;
export type UserFlowEventType = (typeof USER_FLOW_EVENT_TYPES)[number];

export const USER_FLOW_DEVICE_TYPES = ['mobile', 'tablet', 'desktop'] as const;
export type UserFlowDeviceType = (typeof USER_FLOW_DEVICE_TYPES)[number];

export const USER_FLOW_BATCH_LIMIT = 50;

export class UserFlowEventDto {
  @ApiProperty({ format: 'uuid', description: '재전송 중복 제거용 UUID v4' })
  @IsUUID('4')
  eventId: string;

  @ApiProperty({
    minimum: 0,
    maximum: 100000,
    description: '세션 안에서 브라우저가 매긴 발생 순서',
  })
  @IsInt()
  @Min(0)
  @Max(100000)
  sequence: number;

  @ApiProperty({ enum: USER_FLOW_EVENT_TYPES })
  @IsIn(USER_FLOW_EVENT_TYPES)
  eventType: UserFlowEventType;

  @ApiProperty({
    example: '/ko-KR/game/wordle',
    maxLength: 200,
    description:
      '알려진 웹 경로만 허용. query/hash 금지, 동적 식별자는 서버에서 제거',
  })
  @IsString()
  @MaxLength(200)
  @Matches(/^\/[^?#]*$/)
  path: string;

  @ApiPropertyOptional({
    example: 'button:resume-rag-chat-trigger',
    maxLength: 120,
    description:
      'click은 누른 요소의 종류와 식별자, 기능 이벤트는 기능 이름, error는 오류 종류. 세 경우에 필수',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9:#/._@-]*$/)
  target?: string;

  @ApiPropertyOptional({
    maxLength: 80,
    description: 'click한 요소의 화면 문구. 입력값과 비공개 영역은 보내지 않음',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(/^\P{Cc}+$/u)
  label?: string;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 3600000,
    description: '화면을 보고 있던 시간 또는 기능 처리 시간',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3600000)
  durationMs?: number;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 100,
    description: 'page_leave·page_hidden에서 도달한 최대 스크롤 깊이(%)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  scrollDepth?: number;

  @ApiPropertyOptional({
    example: 'www.google.com',
    maxLength: 100,
    description: 'session_start에서 외부 유입 host. 경로와 query는 받지 않음',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/)
  referrerHost?: string;

  @ApiPropertyOptional({
    enum: USER_FLOW_DEVICE_TYPES,
    description: 'session_start에서 화면 너비로 나눈 기기 구분',
  })
  @IsOptional()
  @IsIn(USER_FLOW_DEVICE_TYPES)
  deviceType?: UserFlowDeviceType;

  @ApiProperty({
    minimum: 0,
    maximum: 3600000,
    description:
      '전송 시점 기준으로 이벤트가 발생한 뒤 지난 시간. 서버 시각에서 빼서 발생 시각을 구함',
  })
  @IsInt()
  @Min(0)
  @Max(3600000)
  ageMs: number;
}

export class UserFlowBatchDto {
  @ApiProperty({
    format: 'uuid',
    description: '브라우저에서 생성한 익명 UUID v4',
  })
  @IsUUID('4')
  visitorId: string;

  @ApiProperty({ format: 'uuid', description: '방문 세션의 익명 UUID v4' })
  @IsUUID('4')
  sessionId: string;

  @ApiProperty({
    type: [UserFlowEventDto],
    minItems: 1,
    maxItems: USER_FLOW_BATCH_LIMIT,
    description: '같은 세션에서 발생한 이벤트 묶음',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(USER_FLOW_BATCH_LIMIT)
  @ValidateNested({ each: true })
  @Type(() => UserFlowEventDto)
  events: UserFlowEventDto[];
}

export class UsageSummaryQueryDto {
  @ApiProperty({
    example: '2026-10-01',
    description: '조회 시작일, 한국 시간 00:00 포함 (YYYY-MM-DD)',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from: string;

  @ApiProperty({
    example: '2026-11-01',
    description: '조회 종료일, 한국 시간 00:00 제외. 최대 93일',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to: string;
}

export class UsageCountsDto {
  @ApiProperty({ minimum: 0 })
  events: number;

  @ApiProperty({ minimum: 0, description: '해당 범위의 고유 익명 브라우저 수' })
  visitors: number;

  @ApiProperty({ minimum: 0 })
  sessions: number;

  @ApiProperty({ minimum: 0 })
  pageViews: number;
}

export class UsageDailyDto extends UsageCountsDto {
  @ApiProperty({ example: '2026-10-15' })
  date: string;
}

export class UsageBreakdownDto {
  @ApiProperty({ description: '경로, 기능 또는 이벤트 이름' })
  value: string;

  @ApiProperty({ minimum: 0 })
  events: number;

  @ApiProperty({ minimum: 0 })
  visitors: number;

  @ApiProperty({ minimum: 0 })
  sessions: number;
}

export class UsageSummaryDto {
  @ApiProperty({ example: '2026-10-01' })
  from: string;

  @ApiProperty({ example: '2026-11-01' })
  to: string;

  @ApiProperty({ example: 'Asia/Seoul' })
  timezone: string;

  @ApiProperty({ type: UsageCountsDto })
  totals: UsageCountsDto;

  @ApiProperty({
    type: [UsageDailyDto],
    description: '활동이 있는 날짜만 반환',
  })
  daily: UsageDailyDto[];

  @ApiProperty({
    type: [UsageBreakdownDto],
    description: '이벤트 수 상위 100 경로',
  })
  paths: UsageBreakdownDto[];

  @ApiProperty({
    type: [UsageBreakdownDto],
    description: '기능이 있는 이벤트만 집계',
  })
  features: UsageBreakdownDto[];

  @ApiProperty({ type: [UsageBreakdownDto] })
  events: UsageBreakdownDto[];
}
