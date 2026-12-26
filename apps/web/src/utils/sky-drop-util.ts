/** 점수에 따라 받는 메달. 낮은 점수부터 둔다. */
export const skyDropMedals = [
  { key: "bronze", score: 4000, icon: "🥉" },
  { key: "silver", score: 5000, icon: "🥈" },
  { key: "gold", score: 6000, icon: "🥇" },
  { key: "diamond", score: 7000, icon: "💎" },
  { key: "trophy", score: 7500, icon: "🏆" },
  { key: "crown", score: 8000, icon: "👑" },
  { key: "star", score: 8500, icon: "⭐" },
] as const;

export type SkyDropMedal = (typeof skyDropMedals)[number];

export const findSkyDropMedal = (score: number): SkyDropMedal | null =>
  skyDropMedals.findLast(medal => score >= medal.score) ?? null;

export const findNextSkyDropMedal = (score: number): SkyDropMedal | null =>
  skyDropMedals.find(medal => score < medal.score) ?? null;

export const getSkyDropMedal = (score: number): string | null =>
  findSkyDropMedal(score)?.icon ?? null;
