import { apiClient } from "@/lib/api-client";

// 응답이 없으면 불러오는 중 화면이나 잠긴 키보드에서 벗어날 수 없으므로 기다림에 끝을 둔다.
const requestTimeoutMs = 10_000;

export interface WordResponse {
  word: string;
}

export interface CheckWordResponse {
  exists: boolean;
}

/**
 * 랜덤 워들 단어를 조회합니다.
 */
export const fetchRandomWord = async (): Promise<string> => {
  const data = await apiClient.get<WordResponse>("/wordle/word", {
    signal: AbortSignal.timeout(requestTimeoutMs),
  });
  return data.word;
};

/**
 * 단어가 유효한지 검증합니다.
 */
export const checkWord = async (word: string): Promise<boolean> => {
  const data = await apiClient.post<CheckWordResponse>(
    "/wordle/check",
    { word },
    { signal: AbortSignal.timeout(requestTimeoutMs) },
  );
  return data.exists;
};
