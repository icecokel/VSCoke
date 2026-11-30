import { ApiError } from "@/lib/api-client";

export type BeatJevErrorMessageKey =
  | "requestFailed"
  | "rateLimited"
  | "invalidAction"
  | "gameNotFound"
  | "stateConflict"
  | "jevUnavailable";

// 서버 오류 메시지는 한국어 고정이라 화면에 그대로 쓰지 않고, 상태 코드로 로케일별 문구를 고른다.
export const getBeatJevErrorMessageKey = (error: unknown): BeatJevErrorMessageKey => {
  if (!(error instanceof ApiError)) return "requestFailed";
  if (error.status === 400) return "invalidAction";
  if (error.status === 404) return "gameNotFound";
  if (error.status === 409) return "stateConflict";
  if (error.status === 429) return "rateLimited";
  if (error.status === 502 || error.status === 503 || error.status === 504) {
    return "jevUnavailable";
  }

  return "requestFailed";
};

export const resolveBeatJevErrorMessage = (
  error: unknown,
  t: (key: BeatJevErrorMessageKey) => string,
): string => t(getBeatJevErrorMessageKey(error));
