"use client";

import { useSyncExternalStore } from "react";
import { usePathname as useRawPathname } from "next/navigation";
import { usePathname } from "@/i18n/navigation";

interface PublishedLocation {
  /** 언어 접두사를 포함한 실제 경로. 지금 렌더링하는 경로의 값인지 비교하는 데 쓴다. */
  rawPathname: string;
  query: string;
}

let publishedLocation: PublishedLocation | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// 문서를 처음 열었을 때는 CurrentLocationSync가 hydrate되기 전에도 주소 표시줄로 query를 알 수 있다.
const getSnapshot = () =>
  (publishedLocation ??= {
    rawPathname: window.location.pathname,
    query: window.location.search.slice(1),
  });
const getServerSnapshot = () => null;

/** CurrentLocationSync만 호출한다. */
export const publishCurrentLocation = (rawPathname: string, query: string): void => {
  if (publishedLocation?.rawPathname === rawPathname && publishedLocation.query === query) return;
  publishedLocation = { rawPathname, query };
  listeners.forEach(listener => listener());
};

/**
 * 현재 경로와 query string. useSearchParams()는 정적 생성에서 가장 가까운 Suspense까지 클라이언트
 * 렌더링으로 바꾸므로, 레이아웃 전체가 쓰는 훅은 CurrentLocationSync가 알려 준 값을 읽는다.
 * 서버 렌더와 hydration, 경로가 막 바뀐 렌더에서는 query를 아직 모르므로 isReady가 false이고,
 * 그때 query로 상태를 바꾸는 effect는 기다려야 한다.
 */
export const useCurrentLocation = (): { pathname: string; query: string; isReady: boolean } => {
  const pathname = usePathname();
  const rawPathname = useRawPathname();
  const published = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isReady = published?.rawPathname === rawPathname;
  return { pathname, query: isReady ? published.query : "", isReady };
};
