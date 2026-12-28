import type { Metadata } from "next";
import { createTranslator, hasLocale } from "next-intl";
import { routing, type Locale } from "@/i18n/routing";
import { getOpenGraphLocale } from "@/lib/open-graph-locale";
import { getOgImage, type OgCard } from "@/lib/site-og-image";
import english from "../../messages/og/en-us.json";
import japanese from "../../messages/og/ja-jp.json";
import korean from "../../messages/og/ko-kr.json";

// 이력서 소개가 다른 화면의 클라이언트 메시지에 포함되지 않도록 공유 문구는 서버에서만 읽는다.
const messages: Record<Locale, typeof korean> = {
  "ko-KR": korean,
  "en-US": english,
  "ja-JP": japanese,
};

interface ShareOptions {
  locale: string;
  url?: string;
  article?: { publishedTime?: string; tags?: string[] };
}

type ShareContent =
  | { card: OgCard; title?: string; description?: string }
  | { card: "score"; score: number; imageUrl: string }
  | { card: "result"; title: string; description: string; imageUrl: string };

export const createShareMetadata = (
  options: ShareOptions & ShareContent,
): Pick<Metadata, "openGraph" | "twitter"> => {
  const { locale, url = "./", article } = options;
  const language = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const t = createTranslator({ locale: language, messages: messages[language] });
  const { title, description } =
    options.card === "result"
      ? options
      : options.card === "score"
        ? {
            title: t("score.title", { score: options.score.toLocaleString(language) }),
            description: t("score.description"),
          }
        : {
            title: options.title ?? t(`${options.card}.title`),
            description: options.description ?? t(`${options.card}.description`),
          };
  const image =
    "imageUrl" in options
      ? { url: options.imageUrl, width: 1200, height: 630 }
      : getOgImage(language, options.card);
  const content = { title, description, images: [{ ...image, alt: title }] };
  return {
    openGraph: {
      ...content,
      url,
      siteName: "VSCOKE",
      locale: getOpenGraphLocale(language),
      ...(article ? { type: "article", authors: ["icecokel"], ...article } : { type: "website" }),
    },
    twitter: { ...content, card: "summary_large_image" },
  };
};
