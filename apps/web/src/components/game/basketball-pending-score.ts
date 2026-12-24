import { maxBasketballScore, type RoundStats } from "./arcade-basketball-engine";

const pendingKey = "vscoke-basketball-pending-score";

interface PendingBasketballScore {
  score: number;
  timestamp: number;
  stats: RoundStats | null;
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

// 통계가 없거나 깨졌어도 점수는 제출할 수 있어야 하므로 통계만 버린다.
const parseStats = (value: unknown): RoundStats | null => {
  if (!value || typeof value !== "object") return null;
  const { attempts, baskets, perfectShots, bestStreak } = value as Record<string, unknown>;
  if (!isCount(attempts) || !isCount(baskets) || !isCount(perfectShots) || !isCount(bestStreak))
    return null;
  if (baskets > attempts || perfectShots > baskets || bestStreak > baskets) return null;
  return { attempts, baskets, perfectShots, bestStreak };
};

export const readPendingBasketballScore = (): PendingBasketballScore | null => {
  try {
    const raw = sessionStorage.getItem(pendingKey);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const { score, timestamp, stats } = value as Record<string, unknown>;
    if (
      typeof score !== "number" ||
      !Number.isInteger(score) ||
      score < 1 ||
      score > maxBasketballScore ||
      typeof timestamp !== "number" ||
      !Number.isFinite(timestamp) ||
      timestamp > Date.now() ||
      Date.now() - timestamp > 600_000
    )
      return null;
    return { score, timestamp, stats: parseStats(stats) };
  } catch {
    return null;
  }
};

export const savePendingBasketballScore = (score: number, stats: RoundStats | null): boolean => {
  try {
    sessionStorage.setItem(pendingKey, JSON.stringify({ score, stats, timestamp: Date.now() }));
    return true;
  } catch {
    return false;
  }
};

export const clearPendingBasketballScore = (): void => {
  try {
    sessionStorage.removeItem(pendingKey);
  } catch {
    // 결과 화면의 수동 제출은 저장소 사용 여부와 무관하게 동작한다.
  }
};
