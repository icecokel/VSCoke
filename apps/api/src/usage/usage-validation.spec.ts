import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  UsageEventDto,
  UsageSummaryQueryDto,
  UserFlowBatchDto,
  UserFlowEventDto,
} from './usage.dto';
import {
  getUsageDateRange,
  isAutomatedUserAgent,
  normalizeUsagePath,
  sanitizeUserFlowLabel,
  validateUsageFeature,
  validateUserFlowEvent,
} from './usage-validation';

const validUsageEvent: UsageEventDto = {
  eventId: 'a5fa93a9-5f91-44f0-9f6e-02e4360a1594',
  visitorId: 'b5fa93a9-5f91-44f0-9f6e-02e4360a1594',
  sessionId: 'c5fa93a9-5f91-44f0-9f6e-02e4360a1594',
  eventName: 'page_view',
  path: '/ko-KR/game/wordle',
};

describe('usage event validation', () => {
  it('accepts UUID v4 IDs and the duration boundaries', () => {
    for (const durationMs of [undefined, 0, 3600000]) {
      expect(
        validateSync(
          plainToInstance(UsageEventDto, {
            ...validUsageEvent,
            durationMs,
          }),
        ),
      ).toEqual([]);
    }
  });

  it.each([
    ['eventId', 'a5fa93a9-5f91-14f0-9f6e-02e4360a1594'],
    ['visitorId', 'person@example.com'],
    ['sessionId', 'token'],
    ['eventName', 'custom_event'],
    ['feature', 'custom_feature'],
    ['path', '/ko-KR?token=private'],
    ['path', '/ko-KR#private'],
    ['path', `/${'a'.repeat(200)}`],
    ['durationMs', -1],
    ['durationMs', 3600001],
    ['durationMs', 0.5],
  ])('rejects invalid %s: %s', (property, value) => {
    const errors = validateSync(
      plainToInstance(UsageEventDto, {
        ...validUsageEvent,
        [property]: value,
      }),
    );
    expect(errors.map((error) => error.property)).toContain(property);
  });

  it('rejects unrecognized fields instead of accepting arbitrary metadata', () => {
    expect(
      validateSync(
        plainToInstance(UsageEventDto, {
          ...validUsageEvent,
          metadata: { question: 'private' },
        }),
        { whitelist: true, forbidNonWhitelisted: true },
      )[0].property,
    ).toBe('metadata');
  });

  it.each([
    ['/ja-JP', '/ja-JP'],
    ['/en-US/game/wordle/', '/en-US/game/wordle'],
    ['/ko-KR/game/arcade-basketball', '/ko-KR/game/arcade-basketball'],
    ['/ko-KR/share/private-token', '/ko-KR/share/:id'],
    ['/ko-KR/hobby/espresso/123', '/ko-KR/hobby/espresso/:id'],
    ['/ko-KR/resume/private-slug', '/ko-KR/resume/:slug'],
    ['/en-US/blog/2026/private-title', '/en-US/blog/:slug'],
    ['/en-US/blog/preview/private-title', '/en-US/blog/preview/:slug'],
    ['/ko-KR/resume/question', '/ko-KR/resume/question'],
    ['/ko-KR/share/:id', '/ko-KR/share/:id'],
    ['/ko-KR/blog/:slug', '/ko-KR/blog/:slug'],
    ['/ko-KR/blog/preview/:slug', '/ko-KR/blog/preview/:slug'],
    ['/ko-KR/resume/:slug', '/ko-KR/resume/:slug'],
    ['/ko-KR/hobby/espresso/:id', '/ko-KR/hobby/espresso/:id'],
  ])('normalizes %s to %s before storing it', (input, output) => {
    expect(normalizeUsagePath(input)).toBe(output);
  });

  it.each([
    '/ko-KR/person@example.com',
    '/ko-KR/access/secret-token',
    '/ko-KR/game/wordle/secret-token',
    '/ko-KR/game/arcade-basketball/secret-token',
    '/ko-KR/blog/%70rivate',
    '/ko-KR/share/id/extra',
    '/ko-KR?question=private',
    '/ko-KR/blog/../../secret',
    '/xx-XX/game/wordle',
    'https://example.com/ko-KR',
  ])('rejects unsupported paths: %s', (path) => {
    expect(() => normalizeUsagePath(path)).toThrow(BadRequestException);
  });

  it('requires event-specific features and accepts page views without a feature', () => {
    expect(() => validateUsageFeature(validUsageEvent)).not.toThrow();
    expect(() =>
      validateUsageFeature({
        ...validUsageEvent,
        eventName: 'chat_completed',
        feature: 'main_chat',
      }),
    ).not.toThrow();
    expect(() =>
      validateUsageFeature({ ...validUsageEvent, eventName: 'chat_completed' }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateUsageFeature({
        ...validUsageEvent,
        eventName: 'game_started',
        feature: 'main_chat',
      }),
    ).toThrow(BadRequestException);
  });
});

const validFlowEvent: UserFlowEventDto = {
  eventId: 'd5fa93a9-5f91-44f0-9f6e-02e4360a1594',
  sequence: 0,
  eventType: 'page_view',
  path: '/ko-KR/readme',
  ageMs: 0,
};

const validateFlowBatch = (events: unknown[]) =>
  validateSync(
    plainToInstance(UserFlowBatchDto, {
      visitorId: validUsageEvent.visitorId,
      sessionId: validUsageEvent.sessionId,
      events,
    }),
    { whitelist: true, forbidNonWhitelisted: true },
  );

describe('user flow batch validation', () => {
  it('accepts every event shape the browser sends', () => {
    const events: UserFlowEventDto[] = [
      {
        ...validFlowEvent,
        eventType: 'session_start',
        referrerHost: 'www.google.com',
        deviceType: 'mobile',
      },
      validFlowEvent,
      {
        ...validFlowEvent,
        eventType: 'click',
        target: 'link:/ko-KR/blog/:slug',
        label: '이력서 PDF 내려받기',
      },
      { ...validFlowEvent, eventType: 'click', target: 'link:ext:github.com' },
      {
        ...validFlowEvent,
        eventType: 'page_hidden',
        durationMs: 3600000,
        scrollDepth: 100,
      },
      { ...validFlowEvent, eventType: 'page_leave', durationMs: 0 },
      { ...validFlowEvent, eventType: 'error', target: 'rejection' },
      {
        ...validFlowEvent,
        eventType: 'game_completed',
        target: 'beat_jev',
        durationMs: 1200,
        ageMs: 3600000,
      },
    ];
    expect(validateFlowBatch(events)).toEqual([]);
    for (const event of events) {
      expect(() => validateUserFlowEvent(event)).not.toThrow();
    }
  });

  it.each([
    ['sequence', -1],
    ['sequence', 100001],
    ['eventType', 'keypress'],
    ['path', '/ko-KR?token=private'],
    ['target', 'button:이름'],
    ['target', `button:${'a'.repeat(120)}`],
    ['label', 'line\nbreak'],
    ['label', 'a'.repeat(81)],
    ['scrollDepth', 101],
    ['referrerHost', 'example.com/private?token=1'],
    ['deviceType', 'watch'],
    ['ageMs', 3600001],
    ['ageMs', undefined],
    ['question', 'private text'],
  ])('rejects an event with invalid %s: %s', (property, value) => {
    const [error] = validateFlowBatch([
      { ...validFlowEvent, [property]: value },
    ]);
    expect(error.property).toBe('events');
    expect(JSON.stringify(error.children)).toContain(`"${property}"`);
  });

  it('accepts 1 to 50 events per batch', () => {
    expect(validateFlowBatch([])[0].property).toBe('events');
    expect(validateFlowBatch(Array(50).fill(validFlowEvent))).toEqual([]);
    expect(validateFlowBatch(Array(51).fill(validFlowEvent))[0].property).toBe(
      'events',
    );
  });

  it.each<[string, Partial<UserFlowEventDto>]>([
    ['a click without a target', { eventType: 'click' }],
    ['a target on a page view', { target: 'button:start' }],
    [
      'a feature event without its feature',
      { eventType: 'game_started', target: 'main_chat' },
    ],
    ['a feature event without a target', { eventType: 'search_used' }],
    ['an error without its kind', { eventType: 'error' }],
    ['an error with free text', { eventType: 'error', target: 'TypeError' }],
    [
      'a duration on an error',
      { eventType: 'error', target: 'runtime', durationMs: 1 },
    ],
    ['a label outside click', { label: '시작' }],
    ['scroll depth outside page exits', { scrollDepth: 10 }],
    [
      'a duration on a click',
      { eventType: 'click', target: 'a', durationMs: 1 },
    ],
    ['entry details outside session start', { deviceType: 'desktop' }],
    ['a referrer outside session start', { referrerHost: 'example.com' }],
  ])('rejects %s', (_name, overrides) => {
    expect(() =>
      validateUserFlowEvent({ ...validFlowEvent, ...overrides }),
    ).toThrow(BadRequestException);
  });
});

describe('user flow storage safeguards', () => {
  it.each([
    'person@example.com',
    '문의 010-1234-5678',
    '+82 10 1234 5678',
    '주문 20261210001',
    'https://example.com/reset?token=secret',
  ])('drops a label that looks like personal data: %s', (label) => {
    expect(sanitizeUserFlowLabel(label)).toBeUndefined();
  });

  it.each([
    '이력서 PDF 내려받기',
    '2025-12-21 약 7분',
    '+ 태그 전체보기 (125)',
  ])('keeps an ordinary interface label: %s', (label) => {
    expect(sanitizeUserFlowLabel(label)).toBe(label);
  });

  it.each([
    undefined,
    '',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
    'facebookexternalhit/1.1',
    'kakaotalk-scrap/1.0',
    'curl/8.7.1',
  ])('treats %s as an automated client', (userAgent) => {
    expect(isAutomatedUserAgent(userAgent)).toBe(true);
  });

  it.each([
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 25.1.0',
  ])('treats %s as a person', (userAgent) => {
    expect(isAutomatedUserAgent(userAgent)).toBe(false);
  });
});

describe('usage summary dates', () => {
  it('converts Korean midnight into UTC with an exclusive ending boundary', () => {
    expect(getUsageDateRange({ from: '2026-10-01', to: '2026-10-02' })).toEqual(
      {
        from: new Date('2026-09-30T15:00:00.000Z'),
        to: new Date('2026-10-01T15:00:00.000Z'),
      },
    );
  });

  it('allows leap days and a maximum of 93 days', () => {
    expect(() =>
      getUsageDateRange({ from: '2024-02-29', to: '2024-03-01' }),
    ).not.toThrow();
    expect(() =>
      getUsageDateRange({ from: '2026-01-01', to: '2026-04-04' }),
    ).not.toThrow();
  });

  it.each([
    { from: '2026-02-29', to: '2026-03-01' },
    { from: '2026-01-01', to: '2026-04-05' },
    { from: '2026-10-02', to: '2026-10-02' },
    { from: '2026-10-03', to: '2026-10-02' },
    { from: '2026-10-01T00:00:00Z', to: '2026-10-02' },
  ])('rejects invalid range %j', (query) => {
    expect(() => getUsageDateRange(query)).toThrow(BadRequestException);
  });

  it('requires both query parameters', () => {
    expect(
      validateSync(plainToInstance(UsageSummaryQueryDto, {})).map(
        (error) => error.property,
      ),
    ).toEqual(['from', 'to']);
  });
});
