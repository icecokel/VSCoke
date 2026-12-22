import { useCallback, useEffect, useState } from "react";
import {
  getGameRanking,
  type CreateGameHistoryDto,
  type GameHistory,
} from "@/services/score-service";

interface UseGameRankingReturn {
  rankings: GameHistory[];
  status: "loading" | "loaded" | "error";
  reload: () => void;
}

export const useGameRanking = (
  gameType: CreateGameHistoryDto["gameType"],
): UseGameRankingReturn => {
  const [rankings, setRankings] = useState<GameHistory[]>([]);
  const [status, setStatus] = useState<UseGameRankingReturn["status"]>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isActive = true;
    setStatus("loading");
    getGameRanking(gameType)
      .then(rows => {
        if (!isActive) return;
        setRankings(rows);
        setStatus("loaded");
      })
      .catch(() => {
        if (isActive) setStatus("error");
      });
    return () => {
      isActive = false;
    };
  }, [gameType, attempt]);

  const reload = useCallback(() => setAttempt(value => value + 1), []);

  return { rankings, status, reload };
};
