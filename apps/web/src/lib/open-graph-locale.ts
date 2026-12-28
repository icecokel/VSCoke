import { routing } from "@/i18n/routing";

const openGraphLocales: Record<(typeof routing.locales)[number], string> = {
  "ko-KR": "ko_KR",
  "en-US": "en_US",
  "ja-JP": "ja_JP",
};

export const getOpenGraphLocale = (locale: string): string =>
  openGraphLocales[locale as (typeof routing.locales)[number]] ?? "ko_KR";
