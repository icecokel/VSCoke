import {
  countdownMs,
  deadlineMs,
  streakBonusStart,
  type BasketballState,
  type Round,
} from "./arcade-basketball-engine";

export type BasketballCue =
  | { kind: "countdown" | "start" | "pickup" | "throw" | "rim" | "board" | "finish" }
  | { kind: "score"; streak: number; isPerfect: boolean };

const finalCountdownSeconds = 3;

const secondsUntil = (targetMs: number, elapsedMs: number): number =>
  Math.max(0, Math.ceil((targetMs - elapsedMs) / 1_000));

const getClockCue = (previous: Round, next: Round): BasketballCue | null => {
  if (previous.elapsedMs < deadlineMs && next.elapsedMs >= deadlineMs) return { kind: "finish" };
  if (previous.elapsedMs < countdownMs && next.elapsedMs >= countdownMs) return { kind: "start" };

  const target = next.elapsedMs < countdownMs ? countdownMs : deadlineMs;
  const seconds = secondsUntil(target, next.elapsedMs);
  const hasTicked = seconds !== secondsUntil(target, previous.elapsedMs);
  return hasTicked && seconds > 0 && seconds <= finalCountdownSeconds
    ? { kind: "countdown" }
    : null;
};

/** 두 상태 사이에 일어난 일을 효과음·진동 신호로 바꾼다. */
export const getBasketballCues = (
  previous: BasketballState,
  next: BasketballState,
): BasketballCue[] => {
  if (previous === next || next.phase === "ready") return [];
  if (previous.phase !== "round") {
    const isNewRound =
      next.phase === "round" && (previous.phase === "ready" || previous.phase === "finished");
    return isNewRound ? [{ kind: "countdown" }] : [];
  }

  const { round } = previous;
  if (next.phase === "finished") {
    // 마지막 공이 들어간 순간 판이 끝나면 슛 정보가 사라지므로 점수 차이로 득점을 알아낸다.
    const points = next.score - round.score;
    const cues: BasketballCue[] = [];
    if (points > 0) {
      const streak = round.streak + 1;
      const basePoints = streak >= streakBonusStart ? 2 : 1;
      cues.push({ kind: "score", streak, isPerfect: points > basePoints });
    }
    if (round.elapsedMs < deadlineMs) cues.push({ kind: "finish" });
    return cues;
  }

  const cues: BasketballCue[] = [];
  const clockCue = getClockCue(round, next.round);
  if (clockCue) cues.push(clockCue);
  if (next.round.heldBall && !round.heldBall) cues.push({ kind: "pickup" });
  if (next.round.stats.attempts > round.stats.attempts) cues.push({ kind: "throw" });

  const resolvedBefore = new Set(round.shots.filter(s => s.isResolved).map(s => s.startedAt));
  for (const shot of next.round.shots) {
    if (!shot.isResolved || resolvedBefore.has(shot.startedAt)) continue;
    if (shot.outcome === "basket") {
      cues.push({ kind: "score", streak: shot.streak, isPerfect: shot.isPerfect });
    } else {
      cues.push({ kind: shot.outcome === "short" ? "rim" : "board" });
    }
  }
  return cues;
};
