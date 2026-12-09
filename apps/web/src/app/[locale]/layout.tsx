import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CurrentLocationSync } from "@/components/current-location-sync";
import { RootDocument } from "@/components/root-document";
import { Toaster } from "@/components/ui/sonner";
import Menubar from "@/components/menubar/menubar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { HistoryTabs } from "@/components/history-tabs/history-tabs";
import AppProvider from "@/contexts/app-provider";
import { HistoryProvider } from "@/contexts/history-context";
import { LoaderProvider } from "@/contexts/loader-context";
import { GameProvider } from "@/contexts/game-context";
import { Loader } from "@/components/loader";
import { getExplorer } from "@/utils/get/explorer";
import { getAllPosts } from "@/lib/blog";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/site-url";

const OPEN_GRAPH_LOCALES: Record<(typeof routing.locales)[number], string> = {
  "ko-KR": "ko_KR",
  "en-US": "en_US",
  "ja-JP": "ja_JP",
};

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export const generateStaticParams = () => {
  return routing.locales.map(locale => ({ locale }));
};

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "metadata" });

  const keywords = t("keywords").split(", ");

  return {
    title: t("title"),
    description: t("description"),
    keywords,
    authors: [{ name: "icecokel" }],
    openGraph: {
      title: t("title"),
      description: t("description"),
      url: siteUrl,
      siteName: t("title"),
      locale: OPEN_GRAPH_LOCALES[locale as (typeof routing.locales)[number]] ?? "ko_KR",
      type: "website",
    },
    twitter: {
      card: "summary",
      title: t("title"),
      description: t("description"),
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

const LocaleLayout = async ({ children, params }: Props) => {
  const { locale } = await params;

  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  setRequestLocale(locale);

  const [messages, explorer] = await Promise.all([getMessages(), getExplorer()]);
  const searchPosts = getAllPosts();

  return (
    <RootDocument locale={locale}>
      <NextIntlClientProvider messages={messages}>
        <Suspense fallback={null}>
          <CurrentLocationSync />
        </Suspense>
        <LoaderProvider>
          <HistoryProvider>
            <GameProvider>
              <AppProvider explorer={explorer} searchPosts={searchPosts}>
                <Loader />
                <Toaster position="top-center" richColors />
                <div className="flex flex-col h-screen overflow-hidden">
                  <Menubar />
                  {/* overflow-hidden은 문서 복원 시 프로그램 스크롤로 탭 줄까지 밀어낼 수 있다. */}
                  <div className="min-h-0 flex-1 overflow-clip">
                    {/* 메뉴바 아래 남은 높이만 쓴다. 기본 min-h-svh는 뷰포트 전체를 차지해 게임 화면 하단이 잘렸다. */}
                    <SidebarProvider defaultOpen={false} className="h-full min-h-0">
                      <AppSidebar />
                      <SidebarInset>
                        <div className="flex flex-col h-full overflow-hidden">
                          <div className="flex-1 overflow-auto bg-gray-900">
                            <HistoryTabs>{children}</HistoryTabs>
                          </div>
                        </div>
                      </SidebarInset>
                    </SidebarProvider>
                  </div>
                </div>
              </AppProvider>
            </GameProvider>
          </HistoryProvider>
        </LoaderProvider>
      </NextIntlClientProvider>
    </RootDocument>
  );
};

export default LocaleLayout;
