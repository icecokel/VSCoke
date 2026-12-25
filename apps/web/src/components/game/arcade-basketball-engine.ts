export const countdownMs = 3_000;
export const roundDurationMs = 30_000;
export const meterSegments = 20;

export interface ShotDifficulty {
  startSegment: number;
  segmentCount: number;
  chargeDurationMs: number;
}

// 판이 흐를수록 득점 구간은 4~5칸에서 2~3칸으로 좁아지고 게이지는 빨라진다. 위치는 끝까지 무작위다.
export const createShotDifficulty = (
  roundProgress: number,
  random: () => number = Math.random,
): ShotDifficulty => {
  const progress = Math.min(1, Math.max(0, roundProgress));
  const segmentCount = Math.round(4 - 2 * progress) + Math.floor(random() * 2);
  const startSegment = Math.floor(random() * (meterSegments - segmentCount + 1));
  const chargeDurationMs = 950 - 350 * progress + random() * 250;
  return { startSegment, segmentCount, chargeDurationMs };
};
export const pickupDurationMs = 240;
export const flightDurationMs = 680;
export const returnDurationMs = 780;
export const traySides = ["left", "right"] as const;

export const deadlineMs = countdownMs + roundDurationMs;
export const streakBonusStart = 3;
// 서버 점수 정책의 상한과 같다. 최대 42회를 모두 정중앙에 넣으면 2점 두 번과 3점 마흔 번이다.
export const maxBasketballScore = 124;

export type TraySide = (typeof traySides)[number];
export type ShotOutcome = "short" | "basket" | "long";

export interface HeldBall {
  side: TraySide;
  pickedAt: number;
  difficulty: ShotDifficulty;
}

export interface Shot {
  side: TraySide;
  startedAt: number;
  pickupAge: number;
  power: number;
  outcome: ShotOutcome;
  isPerfect: boolean;
  isResolved: boolean;
  /** 판정이 끝난 뒤의 득점과 연속 골 수. 그전에는 0이다. */
  points: number;
  streak: number;
}

export interface RoundStats {
  attempts: number;
  baskets: number;
  perfectShots: number;
  bestStreak: number;
}

export interface Round {
  startedAt: number;
  elapsedMs: number;
  score: number;
  streak: number;
  stats: RoundStats;
  chargeStartedAt: number | null;
  heldBall: HeldBall | null;
  shots: Shot[];
}

export type BasketballState =
  | { phase: "ready" }
  | { phase: "round" | "paused"; round: Round }
  | { phase: "finished"; score: number; stats: RoundStats | null };

export type BasketballAction =
  | { type: "restore-result"; score: number; stats: RoundStats | null }
  | { type: "pick"; now: number; side: TraySide; difficulty: ShotDifficulty }
  | { type: "start" | "tick" | "press" | "release" | "cancel" | "pause" | "resume"; now: number };

export const isTrayBallAvailable = (
  round: Pick<Round, "heldBall" | "shots"> | null,
  side: TraySide,
): boolean =>
  !round || (round.heldBall?.side !== side && !round.shots.some(shot => shot.side === side));

export const getShotPower = (elapsedMs: number, difficulty: ShotDifficulty): number =>
  Math.min(1, Math.max(0, elapsedMs / difficulty.chargeDurationMs));

export const getShotOutcome = (power: number, difficulty: ShotDifficulty): ShotOutcome => {
  const start = difficulty.startSegment / meterSegments;
  const end = (difficulty.startSegment + difficulty.segmentCount) / meterSegments;
  if (power < start) return "short";
  if (power > end || (power === end && end < 1)) return "long";
  return "basket";
};

/** 득점 구간의 정중앙. 게이지 전체를 1로 본 위치다. */
export const getPerfectPower = ({ startSegment, segmentCount }: ShotDifficulty): number =>
  (startSegment + segmentCount / 2) / meterSegments;

export const isPerfectShot = (power: number, difficulty: ShotDifficulty): boolean =>
  Math.abs(power - getPerfectPower(difficulty)) * meterSegments <= 0.5;

export const getShotPoints = (isPerfect: boolean, streak: number): number =>
  1 + (isPerfect ? 1 : 0) + (streak >= streakBonusStart ? 1 : 0);

const advanceRound = (round: Round, now: number): Round => {
  const elapsedMs = Math.max(round.elapsedMs, now - round.startedAt);
  let { score, streak, stats } = round;
  const shots = round.shots.flatMap(shot => {
    const age = elapsedMs - shot.startedAt;
    const isResolved = age >= flightDurationMs;
    let nextShot = shot;
    if (isResolved && !shot.isResolved) {
      const isBasket = shot.outcome === "basket";
      streak = isBasket ? streak + 1 : 0;
      const points = isBasket ? getShotPoints(shot.isPerfect, streak) : 0;
      score += points;
      if (isBasket) {
        stats = {
          ...stats,
          baskets: stats.baskets + 1,
          perfectShots: stats.perfectShots + (shot.isPerfect ? 1 : 0),
          bestStreak: Math.max(stats.bestStreak, streak),
        };
      }
      nextShot = { ...shot, isResolved, points, streak };
    }
    return age >= flightDurationMs + returnDurationMs ? [] : [nextShot];
  });

  return {
    ...round,
    elapsedMs,
    score,
    streak,
    stats,
    shots,
    chargeStartedAt: elapsedMs < deadlineMs ? round.chargeStartedAt : null,
  };
};

export const basketballReducer = (
  state: BasketballState,
  action: BasketballAction,
): BasketballState => {
  if (action.type === "restore-result") {
    if (state.phase !== "ready") return state;
    return { phase: "finished", score: action.score, stats: action.stats };
  }
  const { type, now } = action;
  if (type === "start" && (state.phase === "ready" || state.phase === "finished")) {
    return {
      phase: "round",
      round: {
        startedAt: now,
        elapsedMs: 0,
        score: 0,
        streak: 0,
        stats: { attempts: 0, baskets: 0, perfectShots: 0, bestStreak: 0 },
        chargeStartedAt: null,
        heldBall: null,
        shots: [],
      },
    };
  }

  if (state.phase === "paused" && type === "resume") {
    return { phase: "round", round: { ...state.round, startedAt: now - state.round.elapsedMs } };
  }
  if (state.phase !== "round") return state;

  const previous = state.round;
  const round = advanceRound(previous, now);
  const canPlay = round.elapsedMs >= countdownMs && round.elapsedMs < deadlineMs;

  if (round.elapsedMs >= deadlineMs && round.shots.every(shot => shot.isResolved)) {
    return { phase: "finished", score: round.score, stats: round.stats };
  }

  switch (type) {
    case "tick": {
      const hasPickupMotion =
        previous.heldBall && previous.elapsedMs - previous.heldBall.pickedAt < pickupDurationMs;

      if (
        !hasPickupMotion &&
        previous.shots.length === 0 &&
        previous.chargeStartedAt === null &&
        Math.floor(previous.elapsedMs / 1_000) === Math.floor(round.elapsedMs / 1_000)
      ) {
        return state;
      }
      return { phase: "round", round };
    }
    case "pick":
      if (!canPlay || round.heldBall || !isTrayBallAvailable(round, action.side)) return state;
      return {
        phase: "round",
        round: {
          ...round,
          heldBall: { side: action.side, pickedAt: round.elapsedMs, difficulty: action.difficulty },
        },
      };
    case "press":
      if (!canPlay || !round.heldBall || round.chargeStartedAt !== null) return state;
      return { phase: "round", round: { ...round, chargeStartedAt: round.elapsedMs } };
    case "release": {
      if (!canPlay || !round.heldBall || round.chargeStartedAt === null) return state;
      const power = getShotPower(
        round.elapsedMs - round.chargeStartedAt,
        round.heldBall.difficulty,
      );
      const shot: Shot = {
        side: round.heldBall.side,
        startedAt: round.elapsedMs,
        pickupAge: round.elapsedMs - round.heldBall.pickedAt,
        power,
        outcome: getShotOutcome(power, round.heldBall.difficulty),
        isPerfect: isPerfectShot(power, round.heldBall.difficulty),
        isResolved: false,
        points: 0,
        streak: 0,
      };
      return {
        phase: "round",
        round: {
          ...round,
          stats: { ...round.stats, attempts: round.stats.attempts + 1 },
          chargeStartedAt: null,
          heldBall: null,
          shots: [...round.shots, shot],
        },
      };
    }
    case "cancel":
      if (round.chargeStartedAt === null) return state;
      return { phase: "round", round: { ...round, chargeStartedAt: null } };
    case "pause":
      return { phase: "paused", round: { ...round, chargeStartedAt: null } };
    default:
      return state;
  }
};
