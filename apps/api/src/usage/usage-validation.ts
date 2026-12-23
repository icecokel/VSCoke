import { BadRequestException } from '@nestjs/common';
import type {
  UsageEventDto,
  UsageFeature,
  UsageSummaryQueryDto,
  UserFlowEventDto,
} from './usage.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const localePattern = '(?:ko-KR|en-US|ja-JP)';
const staticRoutePattern = new RegExp(
  `^/${localePattern}(?:/(?:package|readme|blog|blog/dashboard|game|game/(?:beat-jev|sky-drop|wordle|poke-lounge|arcade-basketball)|hobby/(?:espresso|recipes)|resume/(?:preview|question)))?$`,
);
const dynamicRoutePattern = new RegExp(
  `^(/${localePattern})/(share|hobby/espresso|resume|blog(?:/preview)?)/([A-Za-z0-9_-]{1,100}(?:/[A-Za-z0-9_-]{1,100})*)$`,
);
const canonicalRoutePattern = new RegExp(
  `^/${localePattern}/(?:share/:id|hobby/espresso/:id|resume/:slug|blog(?:/preview)?/:slug)$`,
);
const eventFeatures: Record<string, readonly UsageFeature[]> = {
  chat_submitted: ['main_chat', 'resume_chat'],
  chat_completed: ['main_chat', 'resume_chat'],
  chat_failed: ['main_chat', 'resume_chat'],
  game_started: ['sky_drop', 'wordle', 'beat_jev'],
  game_completed: ['sky_drop', 'wordle', 'beat_jev'],
  search_used: ['site_search'],
  share_clicked: ['share'],
};

export const normalizeUsagePath = (path: string): string => {
  const normalized = path.length > 1 ? path.replace(/\/$/, '') : path;
  if (
    normalized === '/' ||
    staticRoutePattern.test(normalized) ||
    canonicalRoutePattern.test(normalized)
  )
    return normalized;

  const dynamicRoute = dynamicRoutePattern.exec(normalized);
  if (dynamicRoute) {
    const [, locale, route, slug] = dynamicRoute;
    if (route.startsWith('blog')) return `${locale}/${route}/:slug`;
    if (!slug.includes('/')) {
      return `${locale}/${route}/${route === 'resume' ? ':slug' : ':id'}`;
    }
  }

  throw new BadRequestException('집계할 수 없는 웹 경로입니다.');
};

export const validateUsageFeature = (event: UsageEventDto): void => {
  if (event.eventName === 'page_view') return;
  if (
    !event.feature ||
    !eventFeatures[event.eventName]?.includes(event.feature)
  ) {
    throw new BadRequestException('이벤트에 대응하는 기능을 지정해야 합니다.');
  }
};

// 브라우저 오류 보고(web.error)의 종류와 같다. 메시지와 stack은 흐름 로그에 남기지 않는다.
const flowErrorKinds: readonly string[] = [
  'runtime',
  'rejection',
  'react',
  'api',
];
// 이메일·주소·전화번호·긴 숫자가 들어간 문구는 화면 문구가 아니라 누군가의 정보일 수 있다.
const sensitiveLabelPattern =
  /@|https?:\/\/|\d{6,}|\d{2,4}[-.\s]\d{3,4}[-.\s]\d{4}/;
const automatedUserAgentPattern =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|scrap|facebookexternalhit|preview|monitor|python|curl|wget|httpclient|node-fetch|axios/i;

// 브라우저도 같은 기준으로 거르지만, 수집 API는 누구나 호출할 수 있으므로 저장 직전에 다시 거른다.
export const sanitizeUserFlowLabel = (
  label: string | undefined,
): string | undefined =>
  label === undefined || sensitiveLabelPattern.test(label) ? undefined : label;

// 검색 로봇·미리보기 수집기·헤드리스 브라우저의 방문은 사람의 흐름이 아니다.
export const isAutomatedUserAgent = (userAgent: string | undefined): boolean =>
  !userAgent?.trim() || automatedUserAgentPattern.test(userAgent);

// 이벤트 종류마다 의미가 있는 필드만 받는다. 종류와 맞지 않는 값이 섞이면 묶음 전체를
// 거절해, 잘못 계측한 화면이 조용히 틀린 로그를 쌓지 못하게 한다.
export const validateUserFlowEvent = (event: UserFlowEventDto): void => {
  const { eventType } = event;
  const features: readonly string[] | undefined =
    eventType === 'error' ? flowErrorKinds : eventFeatures[eventType];
  const hasPageMetrics =
    eventType === 'page_leave' || eventType === 'page_hidden';

  if (features) {
    if (!features.includes(event.target ?? '')) {
      throw new BadRequestException(
        '이벤트에 대응하는 기능 또는 오류 종류를 지정해야 합니다.',
      );
    }
  } else if (eventType === 'click' ? !event.target : event.target) {
    throw new BadRequestException(
      'target은 click·기능·error 이벤트에만 지정합니다.',
    );
  }
  if (event.label !== undefined && eventType !== 'click') {
    throw new BadRequestException('label은 click에만 지정합니다.');
  }
  if (event.scrollDepth !== undefined && !hasPageMetrics) {
    throw new BadRequestException(
      'scrollDepth는 화면을 떠나는 이벤트에만 지정합니다.',
    );
  }
  if (
    event.durationMs !== undefined &&
    !hasPageMetrics &&
    !(eventType in eventFeatures)
  ) {
    throw new BadRequestException('durationMs를 지정할 수 없는 이벤트입니다.');
  }
  if (
    (event.referrerHost !== undefined || event.deviceType !== undefined) &&
    eventType !== 'session_start'
  ) {
    throw new BadRequestException('유입 정보는 session_start에만 지정합니다.');
  }
};

const parseKstDate = (date: string): Date => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestException('날짜는 YYYY-MM-DD 형식이어야 합니다.');
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new BadRequestException('유효하지 않은 날짜입니다.');
  }
  return new Date(parsed.getTime() - KST_OFFSET_MS);
};

export const getUsageDateRange = (
  query: UsageSummaryQueryDto,
): { from: Date; to: Date } => {
  const from = parseKstDate(query.from);
  const to = parseKstDate(query.to);
  const days = (to.getTime() - from.getTime()) / DAY_MS;
  if (days <= 0 || days > 93) {
    throw new BadRequestException('집계 기간은 1일부터 93일까지여야 합니다.');
  }
  return { from, to };
};
