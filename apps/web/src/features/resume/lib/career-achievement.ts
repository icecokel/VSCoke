export interface CareerAchievementParts {
  summary: string;
  skills: string[];
}

/**
 * 경력 성과 원문의 마지막 기술 목록 줄만 분리한다.
 * 기술 목록 줄이 없으면 null을 돌려주며, 호출부는 원문을 그대로 표시한다.
 */
export const splitCareerAchievement = (text: string): CareerAchievementParts | null => {
  const trimmed = text.trim();
  const match = /(?:^|\n)(?:기술|技術|Tech)\s*[:：][ \t]*([^\n]+)$/u.exec(trimmed);
  if (!match) return null;
  return {
    summary: trimmed.slice(0, match.index).trim(),
    skills: match[1]
      .split(",")
      .map(item => item.trim())
      .filter(Boolean),
  };
};
