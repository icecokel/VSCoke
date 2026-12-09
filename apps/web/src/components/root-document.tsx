import type { ReactNode } from "react";
import { Noto_Sans_KR } from "next/font/google";
import { GoogleAnalytics } from "@/components/google-analytics";
import { GoogleTagManager } from "@/components/google-tag-manager";
import { UsageTracker } from "@/components/usage-tracker";
import { ErrorTracker } from "@/components/error-tracker";

const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["100", "400", "700", "900"],
});

/** <html>과 <body>. 언어를 경로에서 받는 쪽([locale] 레이아웃, 최상위 not-found)이 그린다. */
export const RootDocument = ({ locale, children }: { locale: string; children: ReactNode }) => (
  <html lang={locale} className={`${notoSansKr.className} dark`}>
    <body>
      <ErrorTracker />
      <UsageTracker />
      <GoogleAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
      <GoogleTagManager containerId={process.env.NEXT_PUBLIC_GTM_ID} />
      {children}
    </body>
  </html>
);
