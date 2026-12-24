import { routing } from "@/i18n/routing";
import { parseHistoryUrl } from "@/lib/history-path";

const localePath = new RegExp(`^/(?:${routing.locales.join("|")})(/.*)?$`);

/**
 * 로그인을 시작한 화면의 사이트 안 경로(언어 구간 제외)를 돌려준다. 주소가 이 사이트의 화면이 아니면 null이다.
 * 주소 전체가 아니라 경로만 돌려주므로 값이 조작되어도 다른 사이트로 이어지지 않는다.
 */
export const getSignInReturnPath = (
  callbackUrl: string | undefined,
  host: string | null,
): string | null => {
  if (!callbackUrl || !host) return null;
  let url: URL;
  try {
    url = new URL(callbackUrl, `http://${host}`);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol) || url.host !== host.toLowerCase()) return null;
  const match = localePath.exec(url.pathname);
  if (!match) return null;
  const path = `${match[1] ?? "/"}${url.search}${url.hash}`;
  // 안내 화면 자신으로는 되돌리지 않는다.
  if (path.startsWith("/auth/") || !parseHistoryUrl(path)) return null;
  return path;
};
