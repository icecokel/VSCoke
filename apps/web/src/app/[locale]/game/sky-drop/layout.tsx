import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { getOpenGraphLocale } from "@/lib/open-graph-locale";
import { skyDropOgImage } from "@/lib/site-og-image";

// 화면이 클라이언트 컴포넌트라도 브라우저 탭 제목과 설명이 언어별로 나오도록 구간 메타데이터를 둔다.
export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const [t, site] = await Promise.all([
    getTranslations({ locale, namespace: "Game" }),
    getTranslations({ locale, namespace: "metadata" }),
  ]);
  const title = t("skyDrop.title");
  const description = t("skyDropDesc");
  const images = [{ ...skyDropOgImage, alt: title }];

  return {
    title,
    description,
    // 여기서 정한 openGraph는 사이트 공통 값과 합쳐지지 않고 통째로 바뀌므로 공통 항목도 함께 적는다.
    openGraph: {
      title,
      description,
      url: "./",
      siteName: site("title"),
      locale: getOpenGraphLocale(locale),
      type: "website",
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
};

const GameSkyDropLayout = ({ children }: { children: ReactNode }) => children;

export default GameSkyDropLayout;
