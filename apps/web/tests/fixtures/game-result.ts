import type { components } from "@/types/api";

export const gameResults: components["schemas"]["GameHistoryResponseDto"][] = [
  {
    id: "5b0e6f0a-3f3c-4c58-9d0e-0a1b2c3d4e01",
    score: 1200,
    gameType: "SKY_DROP",
    createdAt: "2026-01-15T03:00:00.000Z",
    user: { displayName: "Fixture Player" },
  },
  {
    id: "5b0e6f0a-3f3c-4c58-9d0e-0a1b2c3d4e02",
    score: 42,
    gameType: "ARCADE_BASKETBALL",
    createdAt: "2026-01-15T03:00:00.000Z",
    user: { displayName: "Fixture Player" },
  },
];
