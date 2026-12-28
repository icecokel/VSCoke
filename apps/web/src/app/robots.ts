import { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  // 공개 공유 링크는 미리보기 봇이 읽을 수 있게 두고, 검색 색인은 페이지의 noindex로 막는다.
  const localizedDisallow = routing.locales.map(locale => `/${locale}/blog/dashboard`);

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", ...localizedDisallow],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
