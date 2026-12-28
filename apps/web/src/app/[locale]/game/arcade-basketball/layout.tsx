import { createShareMetadata } from "@/lib/share-metadata";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

// 화면이 클라이언트 컴포넌트라도 브라우저 탭 제목과 설명이 언어별로 나오도록 구간 메타데이터를 둔다.
export const generateMetadata = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Game" });

  const content = {
    title: t("arcadeBasketball.title"),
    description: t("arcadeBasketball.description"),
  };
  return { ...content, ...createShareMetadata({ locale, card: "arcade", ...content }) };
};

const GameArcadeBasketballLayout = ({ children }: { children: ReactNode }) => children;

export default GameArcadeBasketballLayout;
