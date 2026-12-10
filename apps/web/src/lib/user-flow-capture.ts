import { getUsagePath, trackUserFlowEvent } from "@/lib/usage-analytics";
import { userFlowLog } from "@/lib/user-flow-log";

type FlowTarget = { target: string; label?: string };
type PageState = {
  path: string;
  visibleSince: number | undefined;
  visibleMs: number;
  scroller: HTMLElement | undefined;
  scrollDepth: number | undefined;
};

const interactiveSelector = [
  "a[href]",
  "button",
  "summary",
  "select",
  'input[type="checkbox"]',
  'input[type="radio"]',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="option"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="treeitem"]',
  "[data-flow]",
].join(",");
const regionSelector =
  '[data-flow-region], dialog, [role="dialog"], [role="menu"], nav, header, aside, footer, form, main';
const tagKinds: Record<string, string> = {
  a: "link",
  button: "button",
  summary: "summary",
  select: "select",
};
const targetLimit = 120;
const labelLimit = 80;
const maxClicksPerMinute = 40;
const maxErrorsPerMinute = 5;
// 이메일·주소·전화번호·긴 숫자가 들어간 문구는 화면 문구가 아니라 누군가의 정보일 수 있다.
// 수집 API도 저장 전에 같은 기준으로 다시 거른다.
const sensitiveLabelPattern = /@|https?:\/\/|\d{6,}|\d{2,4}[-.\s]\d{3,4}[-.\s]\d{4}/;
const maxDurationMs = 3_600_000;
const scrollSampleMs = 250;

let page: PageState | undefined;
let clickTimes: number[] = [];
let errorTimes: number[] = [];
let lastScrollSampleAt = 0;
let lastScrollTarget: EventTarget | null = null;

const sanitize = (value: string): string =>
  value
    .replace(/[^A-Za-z0-9:#/._@-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .slice(0, targetLimit);

const describeLink = (anchor: HTMLAnchorElement): string => {
  try {
    const url = new URL(anchor.href, window.location.href);
    if (!/^https?:$/.test(url.protocol)) return url.protocol.replace(":", "");
    if (url.origin !== window.location.origin) return `ext:${url.hostname}`;
    if (url.pathname === window.location.pathname && url.hash) return "#";
    // 집계와 같은 규칙으로 상세 slug·ID를 지운다. 목록에 없는 내부 주소는 주소를 남기지 않는다.
    return getUsagePath(url.pathname) ?? "internal";
  } catch {
    return "invalid";
  }
};

const readLabel = (element: Element): string | undefined => {
  if (element.closest("[data-flow-private]")) return undefined;
  // 입력 요소의 글자는 사용자가 넣은 값일 수 있어 이름표만 읽는다. 카드처럼 내용이 긴
  // 요소는 제목이 그 요소를 가장 잘 가리킨다.
  const isField = element instanceof HTMLInputElement || element instanceof HTMLSelectElement;
  const raw =
    element.getAttribute("aria-label") ??
    element.getAttribute("title") ??
    (isField
      ? ""
      : (element.querySelector("h1, h2, h3, h4, h5, h6")?.textContent ??
        // innerText는 블록 사이를 줄바꿈으로 나눠 붙어 있는 문구를 떼어 준다.
        ((element instanceof HTMLElement && element.innerText) || element.textContent || "")));
  const text = raw.replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (!text || sensitiveLabelPattern.test(text)) return undefined;

  let label = "";
  for (const character of text) {
    if (label.length + character.length > labelLimit) break;
    label += character;
  }
  return label.trim() || undefined;
};

/** 클릭한 지점에서 가장 가까운 조작 요소를 종류와 식별자로 요약한다. */
export const describeFlowTarget = (start: Element): FlowTarget | undefined => {
  const element = start.closest(interactiveSelector);
  if (!element || element.closest("[data-flow-ignore]")) return undefined;

  const tag = element.tagName.toLowerCase();
  const kind =
    element.getAttribute("role") ??
    tagKinds[tag] ??
    (element instanceof HTMLInputElement ? element.type : "element");
  const id = element.getAttribute("id");
  const region = element.closest(regionSelector);
  const identifier =
    element.getAttribute("data-flow") ??
    element.getAttribute("data-testid") ??
    (element instanceof HTMLAnchorElement ? describeLink(element) : undefined) ??
    // 프레임워크가 만든 id는 렌더마다 달라 식별자로 쓸 수 없다.
    (id && /^[A-Za-z][\w-]*$/.test(id) && !id.startsWith("radix-") ? `#${id}` : undefined) ??
    `@${
      region
        ? (region.getAttribute("data-flow-region") ??
          region.getAttribute("role") ??
          region.tagName.toLowerCase())
        : "page"
    }`;

  const target = sanitize(`${kind}:${identifier}`);
  return target ? { target, label: readLabel(element) } : undefined;
};

const getVisibleMs = (state: PageState): number =>
  state.visibleMs + (state.visibleSince === undefined ? 0 : performance.now() - state.visibleSince);

const reportPageExit = (eventType: "page_leave" | "page_hidden") => {
  if (!page) return;
  // 스크롤 중에는 간격을 두고 재므로 멈춘 위치를 여기서 한 번 더 잰다.
  sampleScrollDepth(page.scroller ?? lastScrollTarget);
  trackUserFlowEvent(eventType, {
    path: page.path,
    durationMs: Math.min(maxDurationMs, Math.max(0, Math.round(getVisibleMs(page)))),
    scrollDepth: page.scrollDepth,
  });
};

/** 화면 이동을 알린다. 이전 화면의 체류 기록을 먼저 남기고 새 화면의 측정을 시작한다. */
export const enterUserFlowPage = (path: string): void => {
  reportPageExit("page_leave");
  lastScrollTarget = null;
  page = {
    path,
    visibleSince: document.visibilityState === "visible" ? performance.now() : undefined,
    visibleMs: 0,
    scroller: undefined,
    scrollDepth: undefined,
  };
};

const onHidden = () => {
  // visibilitychange와 pagehide가 연달아 와도 숨김은 한 번만 기록한다.
  if (!page || page.visibleSince === undefined) return;
  page.visibleMs = getVisibleMs(page);
  page.visibleSince = undefined;
  reportPageExit("page_hidden");
  // 탭을 닫으면 다음 전송 기회가 없으므로 모아 둔 이벤트를 바로 보낸다.
  void userFlowLog.flush();
};

const onVisible = () => {
  if (page && page.visibleSince === undefined && document.visibilityState === "visible") {
    page.visibleSince = performance.now();
  }
};

const onVisibilityChange = () => {
  if (document.visibilityState === "hidden") onHidden();
  else onVisible();
};

const keepRecent = (times: number[]): number[] => {
  const now = Date.now();
  return times.filter(time => now - time < 60_000);
};

const onClick = (event: MouseEvent) => {
  // 코드가 만든 클릭(파일 내려받기 등)은 사용자의 조작이 아니다.
  if (!event.isTrusted || !(event.target instanceof Element)) return;
  const described = describeFlowTarget(event.target);
  if (!described) return;

  // 연타가 많은 화면이 큐와 수집 한도를 채우지 않도록 분당 기록 수를 제한한다.
  clickTimes = keepRecent(clickTimes);
  if (clickTimes.length >= maxClicksPerMinute) return;
  clickTimes.push(Date.now());
  trackUserFlowEvent("click", described);
};

/** 브라우저 오류가 난 지점을 흐름에 표시한다. 메시지와 stack은 오류 보고에만 남긴다. */
export const recordUserFlowError = (
  kind: "runtime" | "rejection" | "react" | "api",
  path: string,
): void => {
  // 같은 오류가 반복되는 화면이 앞뒤의 조작 기록을 밀어내지 않게 한다.
  errorTimes = keepRecent(errorTimes);
  if (errorTimes.length >= maxErrorsPerMinute) return;
  errorTimes.push(Date.now());
  trackUserFlowEvent("error", { path, target: kind });
};

const sampleScrollDepth = (target: EventTarget | null) => {
  const scroller = target === document ? document.scrollingElement : target;
  const main = document.querySelector("main");
  // 본문을 담은 큰 영역만 읽기 진행도로 본다. 사이드바·코드 블록 스크롤은 제외한다.
  if (
    !page ||
    !(scroller instanceof HTMLElement) ||
    (main && !scroller.contains(main) && !main.contains(scroller)) ||
    scroller.clientHeight < window.innerHeight / 2 ||
    scroller.scrollHeight <= scroller.clientHeight
  )
    return;

  const depth = Math.round(
    ((scroller.scrollTop + scroller.clientHeight) / scroller.scrollHeight) * 100,
  );
  page.scroller = scroller;
  page.scrollDepth = Math.max(page.scrollDepth ?? 0, Math.min(100, depth));
};

const onScroll = (event: Event) => {
  lastScrollTarget = event.target;
  // 스크롤마다 레이아웃을 읽지 않도록 간격을 두고 잰다.
  const now = performance.now();
  if (now - lastScrollSampleAt < scrollSampleMs) return;
  lastScrollSampleAt = now;
  sampleScrollDepth(event.target);
};

/** 문서 전체의 클릭·스크롤·숨김을 듣기 시작하고, 해제 함수를 돌려준다. */
export const startUserFlowCapture = (): (() => void) => {
  document.addEventListener("click", onClick, true);
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pagehide", onHidden);
  window.addEventListener("pageshow", onVisible);

  return () => {
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("scroll", onScroll, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", onHidden);
    window.removeEventListener("pageshow", onVisible);
  };
};
