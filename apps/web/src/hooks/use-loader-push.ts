"use client";

import { useCallback } from "react";
import { useLoader } from "@/contexts/loader-context";
import { useRouter } from "@/i18n/navigation";
import { getHistoryPath } from "@/lib/history-path";
import { useHistory } from "./use-history";

interface LoaderPushOptions {
  /** 다른 화면으로 가는 이동에 로더를 띄울지 여부. */
  showLoader?: boolean;
}

/**
 * 로더 상태를 맞추는 push. Loader는 주소가 바뀌어야 이동이 끝난 것을 안다. 지금 주소로 가는 이동은
 * 대기 중인 다른 이동을 취소하면서 주소는 그대로 두므로, 여기서 로더를 직접 끈다.
 */
export const useLoaderPush = () => {
  const router = useRouter();
  const { currentPath } = useHistory();
  const { startLoader, endLoader } = useLoader();

  return useCallback(
    (path: string, { showLoader = false }: LoaderPushOptions = {}) => {
      if (getHistoryPath(path) === currentPath) {
        endLoader();
      } else if (showLoader) {
        void router.prefetch(path);
        startLoader();
      }
      router.push(path);
    },
    [currentPath, endLoader, router, startLoader],
  );
};
