import { getApiBaseUrl } from "@/lib/constants";
import type { components } from "@/types/api";

type FlowBatch = components["schemas"]["UserFlowBatchDto"];
type FlowEvent = components["schemas"]["UserFlowEventDto"];
type FlowIdentity = Pick<FlowBatch, "visitorId" | "sessionId">;
type QueuedEvent = FlowIdentity & { event: Omit<FlowEvent, "ageMs">; occurredAt: number };
type SequenceState = { sessionId: string; next: number };

export type UserFlowEventFields = Omit<FlowEvent, "eventId" | "sequence" | "ageMs">;

const sequenceKey = "vscoke-usage-flow";
const batchLimit = 50;
const queueLimit = 200;
const sequenceLimit = 100_000;
const flushThreshold = 20;
const flushDelayMs = 10_000;
const retryDelayMs = 60_000;
const serverErrorAttemptLimit = 3;
const maxAgeMs = 3_600_000;
const hostPattern = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;

const readStoredSequence = (): SequenceState | undefined => {
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(sequenceKey) ?? "null");
    if (
      stored &&
      typeof stored === "object" &&
      "sessionId" in stored &&
      typeof stored.sessionId === "string" &&
      "next" in stored &&
      typeof stored.next === "number" &&
      Number.isInteger(stored.next) &&
      stored.next >= 0
    ) {
      return { sessionId: stored.sessionId, next: stored.next };
    }
  } catch {
    // 저장소가 차단된 브라우저에서는 현재 문서의 메모리로만 순서를 잇는다.
  }
  return undefined;
};

const getEntryContext = (hasEarlierSession: boolean): Partial<UserFlowEventFields> => {
  const context: Partial<UserFlowEventFields> = {};
  const width = window.innerWidth;
  if (Number.isFinite(width)) {
    context.deviceType = width < 768 ? "mobile" : width < 1024 ? "tablet" : "desktop";
  }
  // 같은 탭에서 세션만 바뀐 경우 referrer는 이전 세션의 유입 경로다.
  if (hasEarlierSession) return context;
  try {
    const referrer = new URL(document.referrer);
    const host = referrer.hostname.toLowerCase();
    if (referrer.origin !== window.location.origin && host.length <= 100 && hostPattern.test(host))
      context.referrerHost = host;
  } catch {
    // 직접 방문이거나 referrer를 읽을 수 없으면 유입 host 없이 기록한다.
  }
  return context;
};

export const createUserFlowLog = () => {
  let queue: QueuedEvent[] = [];
  let memorySequence: SequenceState | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isSending = false;
  let retryAt = 0;
  let serverErrorAttempts = 0;

  const schedule = (delayMs: number) => {
    if (timer !== undefined) {
      if (delayMs > 0) return;
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, delayMs);
  };

  const flush = async (): Promise<void> => {
    // 진행 중인 요청과 실패 뒤 대기는 화면 숨김이나 임계값 도달도 앞지르지 못한다.
    // 요청이 겹치면 같은 이벤트가 여러 번 나가 수집 한도를 스스로 소진한다.
    if (isSending) return;
    const now = Date.now();
    queue = queue.filter(item => now - item.occurredAt <= maxAgeMs);
    if (queue.length === 0) return;
    if (now < retryAt) {
      schedule(retryAt - now);
      return;
    }
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }

    let endpoint: string;
    try {
      endpoint = `${getApiBaseUrl()}/usage/flow-events`;
    } catch {
      // 수집 주소가 없는 환경에서는 다시 시도해도 결과가 같으므로 기록을 버린다.
      queue = [];
      return;
    }

    const { visitorId, sessionId } = queue[0];
    const batch = queue
      .filter(item => item.visitorId === visitorId && item.sessionId === sessionId)
      .slice(0, batchLimit);
    const body: FlowBatch = {
      visitorId,
      sessionId,
      events: batch.map(item => ({ ...item.event, ageMs: Math.max(0, now - item.occurredAt) })),
    };

    isSending = true;
    let shouldRetry = false;
    let isServerError = false;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Request-Id": crypto.randomUUID() },
        body: JSON.stringify(body),
        keepalive: true,
        signal: AbortSignal.timeout(5000),
        credentials: "omit",
      });
      // 형식 오류(4xx)는 다시 보내도 같은 결과이므로 버린다. 429와 5xx만 같은 ID로 재시도한다.
      isServerError = response.status >= 500;
      shouldRetry = response.status === 429 || isServerError;
    } catch {
      shouldRetry = true;
    } finally {
      isSending = false;
    }

    // 서버가 같은 묶음에 계속 오류를 내면 그 묶음이 뒤의 이벤트까지 막는다. 몇 번 시도한 뒤에는
    // 버리고 다음 묶음으로 넘어간다.
    serverErrorAttempts = isServerError ? serverErrorAttempts + 1 : 0;
    const isAbandoned = serverErrorAttempts >= serverErrorAttemptLimit;
    if (isAbandoned) serverErrorAttempts = 0;
    if (shouldRetry) {
      retryAt = Date.now() + retryDelayMs;
      if (!isAbandoned) {
        schedule(retryDelayMs);
        return;
      }
    }
    queue = queue.filter(item => !batch.includes(item));
    if (queue.length > 0) schedule(queue.length >= flushThreshold ? 0 : flushDelayMs);
  };

  const record = (identity: FlowIdentity, fields: UserFlowEventFields): void => {
    let state = memorySequence ?? readStoredSequence();
    const hasEarlierSession = state !== undefined;
    if (state?.sessionId !== identity.sessionId) state = { sessionId: identity.sessionId, next: 0 };

    const occurredAt = Date.now();
    const push = (event: UserFlowEventFields) => {
      if (state.next > sequenceLimit) return;
      const sequence = state.next;
      state.next += 1;
      if (queue.length >= queueLimit) return;
      queue.push({
        ...identity,
        occurredAt,
        event: { ...event, eventId: crypto.randomUUID(), sequence },
      });
    };
    if (state.next === 0) {
      push({
        eventType: "session_start",
        path: fields.path,
        ...getEntryContext(hasEarlierSession),
      });
    }
    push(fields);

    memorySequence = state;
    try {
      window.sessionStorage.setItem(sequenceKey, JSON.stringify(state));
    } catch {
      // 순서 저장 실패가 사용자의 기능 실행을 막지 않는다.
    }
    schedule(queue.length >= flushThreshold ? 0 : flushDelayMs);
  };

  return { record, flush };
};

export const userFlowLog = createUserFlowLog();
