"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getPathname } from "@/i18n/navigation";

interface SignInRetryButtonProps {
  /** 로그인을 마친 뒤 돌아갈 사이트 안 경로(언어 구간 제외). */
  returnPath: string;
}

export const SignInRetryButton = ({ returnPath }: SignInRetryButtonProps) => {
  const t = useTranslations("signInError");
  const locale = useLocale();
  const [isRedirecting, setIsRedirecting] = useState(false);

  const handleRetry = () => {
    setIsRedirecting(true);
    signIn("google", { callbackUrl: getPathname({ locale, href: returnPath }) }).catch(() => {
      setIsRedirecting(false);
      toast.error(t("retryFailed"), { id: "sign-in-retry-failed" });
    });
  };

  return (
    <Button type="button" disabled={isRedirecting} onClick={handleRetry}>
      {t("retry")}
    </Button>
  );
};
