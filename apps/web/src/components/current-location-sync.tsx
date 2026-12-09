"use client";

import { useLayoutEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { publishCurrentLocation } from "@/hooks/use-current-location";

/**
 * useSearchParams()를 부르는 유일한 레이아웃 컴포넌트. 정적 생성에서 이 컴포넌트만 클라이언트
 * 렌더링으로 빠지도록 반드시 Suspense로 감싼다.
 */
export const CurrentLocationSync = () => {
  const pathname = usePathname();
  const query = useSearchParams().toString();

  // 화면을 그리기 전에 알려 경로와 query가 어긋난 채 보이지 않게 한다.
  useLayoutEffect(() => {
    publishCurrentLocation(pathname, query);
  }, [pathname, query]);

  return null;
};
