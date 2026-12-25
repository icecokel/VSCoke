import type { Metadata } from "next";
import { siteOgImage } from "@/lib/site-og-image";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "VSCOKE",
  description: "Developer Portfolio & Blog",
  keywords: [
    "개발자",
    "포트폴리오",
    "블로그",
    "Developer",
    "Portfolio",
    "Blog",
    "React",
    "Next.js",
    "Mini Game",
    "Sky Drop",
    "Web Game",
  ],
  authors: [{ name: "icecokel" }],
  openGraph: {
    title: "VSCOKE",
    description: "Developer Portfolio & Blog",
    url: siteUrl,
    siteName: "VSCOKE",
    locale: "ko_KR",
    type: "website",
    images: [{ ...siteOgImage, alt: "VSCOKE" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "VSCOKE",
    description: "Developer Portfolio & Blog",
    images: [{ ...siteOgImage, alt: "VSCOKE" }],
  },
  robots: {
    index: true,
    follow: true,
  },
};

// <html lang>은 요청 언어를 알아야 한다. 여기서 헤더로 언어를 읽으면 모든 페이지가 요청마다
// 렌더링되므로, 문서 뼈대는 경로에서 언어를 받는 [locale] 레이아웃과 not-found가 RootDocument로 그린다.
const RootLayout = ({ children }: Readonly<{ children: React.ReactNode }>) => children;

export default RootLayout;
