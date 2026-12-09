// 빌드 결과표는 generateStaticParams만 있으면 "SSG"로 표시해서, 레이아웃이 요청 헤더를 읽어 모든
// 페이지가 요청마다 렌더링돼도 드러나지 않는다. 실제로 HTML이 만들어진 경로를 확인한다.
import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const distDir = process.env.NEXT_DIST_DIR ?? ".next";
const locales = ["ko-KR", "en-US", "ja-JP"];
const staticPaths = ["", "/blog", "/blog/dashboard", "/game", "/game/wordle", "/package"];

const manifest = JSON.parse(
  await readFile(path.join(webRoot, distDir, "prerender-manifest.json"), "utf8"),
);
const routes = Object.keys(manifest.routes);
const missing = locales
  .flatMap(locale => staticPaths.map(staticPath => `/${locale}${staticPath}`))
  .filter(route => !routes.includes(route));
const hasBlogPosts = locales.every(locale =>
  routes.some(route => /^\/blog\/(dev|journal)\//.test(route.slice(locale.length + 1))),
);

if (missing.length > 0 || !hasBlogPosts) {
  console.error(
    [
      "정적으로 생성돼야 할 페이지가 요청마다 렌더링됩니다.",
      ...missing.map(route => `  - ${route}`),
      ...(hasBlogPosts ? [] : ["  - 블로그 글"]),
      "레이아웃·페이지가 요청 헤더나 쿠키, useSearchParams()를 쓰는지 확인하세요.",
    ].join("\n"),
  );
  process.exit(1);
}

console.log(`정적 생성 경로 ${routes.length}개를 확인했습니다.`);
