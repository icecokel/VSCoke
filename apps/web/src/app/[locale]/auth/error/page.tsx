import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { SignInRetryButton } from "@/components/auth/sign-in-retry-button";
import { CustomLink } from "@/components/custom-link";
import { Button } from "@/components/ui/button";
import { getSignInReturnPath } from "@/lib/sign-in-return-path";

interface SignInErrorPageProps {
  params: Promise<{ locale: string }>;
}

export const generateMetadata = async ({ params }: SignInErrorPageProps): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "signInError" });
  return { title: t("title"), robots: { index: false, follow: false } };
};

const SignInErrorPage = async () => {
  const [t, cookieStore, headerList] = await Promise.all([
    getTranslations("signInError"),
    cookies(),
    headers(),
  ]);
  // 돌아갈 곳은 Auth.js가 로그인 시작 때 남긴 쿠키에서만 찾는다. 주소의 query는 누구나 만들 수 있어 쓰지 않는다.
  const callbackUrl = (
    cookieStore.get("__Secure-authjs.callback-url") ?? cookieStore.get("authjs.callback-url")
  )?.value;
  const returnPath = getSignInReturnPath(callbackUrl, headerList.get("host"));

  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center text-white">
      <h1 className="text-xl font-bold text-balance break-keep">{t("title")}</h1>
      <p className="max-w-md text-pretty break-keep text-gray-300">{t("description")}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <SignInRetryButton returnPath={returnPath ?? "/game"} />
        <Button asChild variant="outline">
          <CustomLink href={returnPath ?? "/game"}>
            {t(returnPath ? "back" : "gameCenter")}
          </CustomLink>
        </Button>
      </div>
    </main>
  );
};

export default SignInErrorPage;
