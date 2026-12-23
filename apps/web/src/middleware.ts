import type { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const handleLocale = createMiddleware(routing);
const resumeDocumentPath = /^\/[^/]+\/(?:readme|resume\/preview)\/?$/;

const middleware = (request: NextRequest) => {
  const response = handleLocale(request);
  // 이력서는 기본 언어로만 제공하므로 다른 언어의 안내 화면을 번역본(hreflang)으로 알리지 않는다.
  if (resumeDocumentPath.test(request.nextUrl.pathname)) response.headers.delete("Link");
  return response;
};

export default middleware;

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
