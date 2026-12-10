"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackUsageEvent } from "@/lib/usage-analytics";
import { enterUserFlowPage, startUserFlowCapture } from "@/lib/user-flow-capture";

export const UsageTracker = () => {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => startUserFlowCapture(), []);

  useEffect(() => {
    if (!pathname || lastPath.current === pathname) return;
    lastPath.current = pathname;
    // 떠나는 화면의 체류 기록이 새 화면의 조회보다 먼저 남아야 흐름의 순서가 맞는다.
    enterUserFlowPage(pathname);
    void trackUsageEvent("page_view", undefined, { path: pathname });
  }, [pathname]);

  return null;
};
