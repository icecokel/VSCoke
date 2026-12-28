import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import type korean from "../../messages/og/ko-kr.json";

export const siteOgImage = { url: "/og.png", width: 1200, height: 630 };
export type OgCard = Exclude<keyof typeof korean, "score">;

export const getOgImage = (locale: string, card: OgCard) => {
  const language = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  return { ...siteOgImage, url: `/og/${language.toLowerCase()}/${card}.png` };
};

export const getBlogCard = (slug: string): OgCard => {
  if (slug === "dev/postgresql-clickhouse-comparison") return "postgresql-clickhouse";
  if (slug === "journal/journey-to-increase-game-users") return "game-sharing";
  return "blog";
};
