"use client";

import { IHistoryItem } from "@/contexts/history-context";
import { useHistoryContext } from "@/contexts/history-context";
import { useRouter } from "@/i18n/navigation";
import { useCurrentLocation } from "./use-current-location";
import { getHistoryPath, getHistoryTabKey } from "@/lib/history-path";
import { getHistoryTitle } from "@/lib/history-title";
import { useTranslations } from "next-intl";
import { requestBlogReadingRestore } from "@/lib/blog-reading-state";

export const useHistory = () => {
  const { history, setHistory, isHydrated, recoverFromNotFound, syncCurrentPath } =
    useHistoryContext();
  const router = useRouter();
  const t = useTranslations("historyTabs");
  const { pathname, query, isReady: isLocationReady } = useCurrentLocation();
  const currentPath = getHistoryPath(`${pathname}${query ? `?${query}` : ""}`);

  const add = ({ path, title }: { path: string; title?: string }) => {
    const now = Date.now();
    const historyPath = getHistoryPath(path);
    const tabKey = getHistoryTabKey(historyPath);
    setHistory((prev: IHistoryItem[]) => {
      if (prev.some(item => getHistoryTabKey(item.path) === tabKey)) {
        return prev.map(item =>
          getHistoryTabKey(item.path) === tabKey
            ? { ...item, path: historyPath, isActive: true, lastAccessedAt: now }
            : { ...item, isActive: false },
        );
      }
      return [
        ...prev.map((item: IHistoryItem) => ({ ...item, isActive: false })),
        {
          isActive: true,
          path: historyPath,
          title: getHistoryTitle(historyPath, t, { navigationTitle: title }),
          lastAccessedAt: now,
        },
      ];
    });
  };

  const remove = ({ path }: IHistoryItem) => {
    setHistory((prev: IHistoryItem[]) => {
      return prev.filter((item: IHistoryItem) => item.path !== getHistoryPath(path));
    });
  };

  const change = ({ path }: IHistoryItem) => {
    const historyPath = getHistoryPath(path);
    setHistory((prev: IHistoryItem[]) =>
      prev.map((item: IHistoryItem) => {
        if (item.path === historyPath) {
          return { ...item, isActive: true, lastAccessedAt: Date.now() };
        }
        return { ...item, isActive: false };
      }),
    );

    if (currentPath !== historyPath) {
      requestBlogReadingRestore(path);
      router.push(path);
    }
  };

  const current = history.find((item: IHistoryItem) => item.path === currentPath);

  return {
    current,
    currentPath,
    history,
    setHistory,
    add,
    remove,
    change,
    // query를 모르는 동안 현재 경로로 탭을 바꾸면 query가 빠진 탭이 생긴다.
    isHydrated: isHydrated && isLocationReady,
    isLocationReady,
    recoverFromNotFound,
    syncCurrentPath,
  };
};
