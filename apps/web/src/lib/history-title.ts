import { parseHistoryUrl } from "./history-path";

interface HistoryTitleOptions {
  documentTitle?: string;
  navigationTitle?: string;
  documents?: ReadonlyArray<{ path: string; title: string }>;
}

export const getHistoryTitle = (
  path: string,
  t: (
    key:
      | "readmeTitle"
      | "readmeFrontendTitle"
      | "readmeVariantTitle"
      | "home"
      | "resumeQuestion"
      | "resumePreview"
      | "share"
      | "signInError",
    values?: Record<string, string>,
  ) => string,
  options: HistoryTitleOptions = {},
): string => {
  const url = parseHistoryUrl(path);
  if (!url) return options.documentTitle || options.navigationTitle || t("home");
  const { pathname, searchParams } = url;
  if (pathname === "/readme") {
    const variant = searchParams.get("resume") ?? "pe";
    if (variant === "pe") return t("readmeTitle");
    if (variant === "fe") return t("readmeFrontendTitle");
    return t("readmeVariantTitle", { variant });
  }
  // 고정 화면은 저장된 제목보다 현재 언어의 이름을 우선해 언어를 바꿔도 탭 이름이 따라온다.
  if (pathname === "/") return t("home");
  if (pathname === "/resume/question") return t("resumeQuestion");
  if (pathname === "/resume/preview") return t("resumePreview");
  if (pathname === "/package") return "package.json";
  if (/^\/share\/[^/]+$/.test(pathname)) return t("share");
  if (pathname === "/auth/error") return t("signInError");

  const slug = pathname.split("/").pop() || pathname;
  if (/^\/resume\/[^/]+$/.test(pathname)) {
    return options.documentTitle || slug;
  }
  const document = options.documents?.find(
    item => parseHistoryUrl(item.path)?.pathname === pathname,
  );
  return document?.title || options.documentTitle || options.navigationTitle || slug;
};
