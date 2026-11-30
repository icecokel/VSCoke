"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const STORAGE_KEY = "vscoke-history";

interface IHistoryItem {
  title: string;
  path: string;
  isActive: boolean;
}

// 언어 경로 밖이라 번역 제공자가 없다. 곧바로 이동하는 짧은 화면이므로 세 언어 문구를 여기에 둔다.
const NOT_FOUND_COPY = {
  "ko-KR": {
    title: "페이지를 찾을 수 없습니다.",
    redirecting: "이동하는 중...",
    home: "메인 페이지로 이동",
  },
  "en-US": { title: "Page not found.", redirecting: "Redirecting...", home: "Go to the main page" },
  "ja-JP": {
    title: "ページが見つかりません。",
    redirecting: "移動しています...",
    home: "メインページへ移動",
  },
} as const;

type NotFoundLocale = keyof typeof NOT_FOUND_COPY;

const detectLocale = (): NotFoundLocale => {
  const cookieLocale = document.cookie.match(/(?:^|; )NEXT_LOCALE=([^;]+)/)?.[1];
  const candidates = [cookieLocale, ...navigator.languages].filter(Boolean) as string[];
  for (const candidate of candidates) {
    const language = candidate.toLowerCase().slice(0, 2);
    if (language === "en") return "en-US";
    if (language === "ja") return "ja-JP";
    if (language === "ko") return "ko-KR";
  }
  return "ko-KR";
};

export default function GlobalNotFound() {
  const pathname = usePathname();
  const router = useRouter();
  const hasProcessedRef = useRef(false);
  const [locale, setLocale] = useState<NotFoundLocale>("ko-KR");
  const copy = NOT_FOUND_COPY[locale];

  useEffect(() => {
    setLocale(detectLocale());
  }, []);

  useEffect(() => {
    if (hasProcessedRef.current) return;
    hasProcessedRef.current = true;

    // localStorage에서 히스토리 가져오기
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      router.replace("/");
      return;
    }

    try {
      const history: IHistoryItem[] = JSON.parse(stored);
      const invalidTabIndex = history.findIndex(item => item.path === pathname);

      if (invalidTabIndex !== -1) {
        // 다음 이동할 탭 결정 (오른쪽 → 왼쪽 → 홈)
        const nextTab = history[invalidTabIndex + 1] || history[invalidTabIndex - 1];

        // 탭 제거
        const updatedHistory = history.filter((_, index) => index !== invalidTabIndex);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedHistory));

        // 다음 탭으로 이동 (없으면 홈으로)
        router.replace(nextTab?.path || "/");
      } else {
        // 히스토리에 없는 경우 홈으로
        router.replace("/");
      }
    } catch {
      router.replace("/");
    }
  }, [pathname, router]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white">
      <h2 className="text-2xl font-bold mb-4" lang={locale}>
        {copy.title}
      </h2>
      <p className="text-gray-400 mb-4 text-sm" lang={locale}>
        {copy.redirecting}
      </p>
      <Link href="/" className="text-blue-400 hover:text-blue-300 hover:underline">
        {copy.home}
      </Link>
    </div>
  );
}
