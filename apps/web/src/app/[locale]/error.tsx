"use client";

import { useEffect, useState, startTransition } from "react";
import { useTranslations } from "next-intl";
import { reportException } from "@/lib/error-reporting";
import { useCustomRouter } from "@/hooks/use-custom-router";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

// React는 받지 못한 코드 조각의 실패 결과를 기억해 다시 요청하지 않는다. 문서를 새로 받아야 복구된다.
const isChunkLoadError = (error: Error): boolean =>
  error.name === "ChunkLoadError" || /Loading (CSS )?chunk/.test(error.message);

const LocaleError = ({ error, reset }: Props) => {
  const t = useTranslations("errorTracking");
  const router = useCustomRouter();
  const [eventId, setEventId] = useState<string>();

  useEffect(() => {
    const nextEventId = crypto.randomUUID();
    setEventId(nextEventId);
    void reportException("react", error, window.location.pathname, "browser", nextEventId);
  }, [error]);

  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center text-white">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <p>{t("description")}</p>
      {eventId && <p className="font-mono text-xs text-gray-400">{t("reference", { eventId })}</p>}
      <button
        type="button"
        onClick={() => {
          if (isChunkLoadError(error)) {
            window.location.reload();
            return;
          }
          startTransition(() => {
            router.refresh();
            reset();
          });
        }}
        className="rounded border px-4 py-2"
      >
        {t("retry")}
      </button>
    </main>
  );
};

export default LocaleError;
