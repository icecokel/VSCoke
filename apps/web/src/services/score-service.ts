import type { components } from "@/types/api";
import { apiClient, ApiError } from "@/lib/api-client";
import {
  isNotFoundReadError,
  isRecoverableReadError,
  logRecoverableReadError,
} from "@/services/api-read-error";

// API 스키마에서 자동 생성된 타입
export type CreateGameHistoryDto = components["schemas"]["CreateGameHistoryDto"];
export type GameHistoryResponseDto = components["schemas"]["GameHistoryResponseDto"];
export type GameHistoryUserDto = components["schemas"]["GameHistoryUserDto"];
export type GameHistory = components["schemas"]["GameRankingHistoryDto"];

// 내부 사용 인터페이스
export interface ScoreSubmissionResult {
  success: boolean;
  message?: string;
  data?: GameHistoryResponseDto;
  status?: number;
  requiresAuth?: boolean;
  unavailable?: boolean;
}

export interface ScoreSubmissionData {
  gameName: string;
  score: number;
  playTime: number;
}

// 응답이 없으면 결과 화면이 "기록 중"에 묶여 재시작도 할 수 없으므로 기다림에 끝을 둔다.
const submitTimeoutMs = 15_000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * 게임 점수를 서버에 제출합니다.
 */
export const submitScore = async (
  data: ScoreSubmissionData,
  token?: string,
): Promise<ScoreSubmissionResult> => {
  if (!token) {
    return {
      success: false,
      message: "인증 토큰이 없습니다.",
      status: 401,
      requiresAuth: true,
    };
  }

  try {
    const gameTypeMap = {
      "sky-drop": "SKY_DROP",
      "arcade-basketball": "ARCADE_BASKETBALL",
    } satisfies Record<string, CreateGameHistoryDto["gameType"]>;
    const gameType = gameTypeMap[data.gameName as keyof typeof gameTypeMap];

    if (!gameType) {
      return {
        success: false,
        message: `지원하지 않는 게임입니다: ${data.gameName}`,
        status: 400,
      };
    }

    const payload: CreateGameHistoryDto = {
      score: data.score,
      gameType,
      playTime: data.playTime,
    };

    const result = await apiClient.post<GameHistoryResponseDto>("/game/result", payload, {
      token,
      signal: AbortSignal.timeout(submitTimeoutMs),
    });
    return {
      success: true,
      message: "점수가 성공적으로 기록되었습니다!",
      data: result,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        success: false,
        message: `점수 기록 실패 (${error.status})`,
        status: error.status,
        requiresAuth: error.status === 401,
        unavailable: error.status !== 401,
      };
    }
    return {
      success: false,
      message: "네트워크 오류가 발생했습니다.",
      unavailable: true,
    };
  }
};

// 없는 결과와 잠시 조회할 수 없는 상태를 같은 값으로 돌려주면 API 장애가 "결과 없음" 화면과
// 오래 캐시되는 미리보기 이미지로 남는다.
type GameResultLookup =
  | { status: "found"; result: GameHistoryResponseDto }
  | { status: "notFound" }
  | { status: "unavailable" };

/**
 * 게임 결과를 조회합니다.
 */
export const getGameResult = async (id: string): Promise<GameResultLookup> => {
  if (!UUID_PATTERN.test(id)) {
    return { status: "notFound" };
  }

  try {
    const result = await apiClient.get<GameHistoryResponseDto>(`/game/result/${id}`, {
      next: { revalidate: 60 },
    });
    return { status: "found", result };
  } catch (error) {
    if (isRecoverableReadError(error)) {
      logRecoverableReadError("game-result", error);
      return { status: isNotFoundReadError(error) ? "notFound" : "unavailable" };
    }

    throw error;
  }
};

/**
 * 게임 랭킹(Top 10)을 조회합니다.
 */
export const getGameRanking = async (
  gameType: CreateGameHistoryDto["gameType"] = "SKY_DROP",
): Promise<GameHistory[]> => {
  const result = await apiClient.get<GameHistory[]>(`/game/ranking?gameType=${gameType}`, {
    cache: "no-store",
  });
  return result;
};
