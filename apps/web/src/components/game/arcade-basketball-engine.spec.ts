import assert from "node:assert/strict";
import { test } from "node:test";
import {
  basketballReducer,
  createShotDifficulty,
  type ShotDifficulty,
  countdownMs,
  flightDurationMs,
  getShotOutcome,
  getShotPower,
  isTrayBallAvailable,
  getShotPoints,
  isPerfectShot,
  maxBasketballScore,
  returnDurationMs,
  roundDurationMs,
  type BasketballState,
} from "./arcade-basketball-engine";

const difficulty: ShotDifficulty = { startSegment: 13, segmentCount: 4, chargeDurationMs: 900 };

test("슛 판정은 민트색 구간 시작과 끝 경계를 구분하고 최대 파워에서 멈춘다", () => {
  assert.equal(getShotPower(1_500, difficulty), 1);
  assert.equal(getShotOutcome(getShotPower(584, difficulty), difficulty), "short");
  assert.equal(getShotOutcome(getShotPower(585, difficulty), difficulty), "basket");
  assert.equal(getShotOutcome(getShotPower(765, difficulty), difficulty), "long");
  assert.equal(getShotOutcome(getShotPower(766, difficulty), difficulty), "long");
});

test("일시정지 중에는 날아가는 공과 시간이 멈추고 재개 후 한 번만 득점한다", () => {
  const deadline = countdownMs + roundDurationMs;
  let state: BasketballState = { phase: "ready" };
  state = basketballReducer(state, { type: "start", now: 0 });
  state = basketballReducer(state, { type: "pick", difficulty, side: "left", now: deadline - 750 });
  state = basketballReducer(state, { type: "press", now: deadline - 700 });
  state = basketballReducer(state, { type: "release", now: deadline - 40 });
  state = basketballReducer(state, { type: "pause", now: deadline + 60 });
  assert.equal(state.phase, "paused");

  const resumedAt = deadline + 10_000;
  const remainingFlight = flightDurationMs - 100;
  assert.equal(basketballReducer(state, { type: "tick", now: resumedAt }), state);
  state = basketballReducer(state, { type: "resume", now: resumedAt });
  state = basketballReducer(state, { type: "tick", now: resumedAt + remainingFlight - 1 });
  assert.equal(state.phase, "round");

  state = basketballReducer(state, { type: "tick", now: resumedAt + remainingFlight });
  assert.deepEqual(state, {
    phase: "finished",
    score: 2,
    stats: { attempts: 1, baskets: 1, perfectShots: 1, bestStreak: 1 },
  });
  assert.equal(basketballReducer(state, { type: "tick", now: resumedAt + 1_000 }), state);
});

test("공은 집거나 날고 있는 동안 같은 자리에서 다시 집을 수 없다", () => {
  let state = basketballReducer({ phase: "ready" }, { type: "start", now: 0 });
  state = basketballReducer(state, { type: "pick", difficulty, side: "left", now: countdownMs });
  assert.equal(
    basketballReducer(state, { type: "pick", difficulty, side: "right", now: countdownMs }),
    state,
  );
  state = basketballReducer(state, { type: "press", now: countdownMs });
  const releasedAt = countdownMs + 660;
  state = basketballReducer(state, { type: "release", now: releasedAt });
  assert.equal(
    basketballReducer(state, { type: "pick", difficulty, side: "left", now: releasedAt }),
    state,
  );
  state = basketballReducer(state, { type: "tick", now: releasedAt + flightDurationMs });
  assert.equal(state.phase, "round");
  assert.equal(state.round.score, 2);
  assert.equal(isTrayBallAvailable(state.round, "left"), false);
  assert.equal(isTrayBallAvailable(state.round, "right"), true);
  state = basketballReducer(state, {
    type: "tick",
    now: releasedAt + flightDurationMs + returnDurationMs,
  });
  assert.equal(state.phase, "round");
  assert.equal(state.round.score, 2);
  assert.equal(isTrayBallAvailable(state.round, "left"), true);
});

test("난이도는 판이 흐를수록 좁고 빨라지며 구간은 항상 게이지 안에 있다", () => {
  const sample = (progress: number, value: number) => createShotDifficulty(progress, () => value);
  assert.deepEqual(sample(0, 0), { startSegment: 0, segmentCount: 4, chargeDurationMs: 950 });
  assert.deepEqual(sample(1, 0), { startSegment: 0, segmentCount: 2, chargeDurationMs: 600 });
  assert.equal(sample(0, 0.999).segmentCount, 5);
  assert.equal(sample(1, 0.999).segmentCount, 3);
  assert.deepEqual(sample(2, 0), sample(1, 0));

  for (const value of [0, 0.5, 0.999]) {
    let previous = sample(0, value);
    for (let progress = 0.1; progress <= 1; progress += 0.1) {
      const next = sample(progress, value);
      assert.ok(next.segmentCount <= previous.segmentCount);
      assert.ok(next.chargeDurationMs < previous.chargeDurationMs);
      assert.ok(next.startSegment + next.segmentCount <= 20);
      previous = next;
    }
  }
});

test("정중앙 반 칸 안쪽만 보너스를 받고 최대 점수는 서버 상한과 같다", () => {
  // 13~17번 칸의 정중앙은 15번 경계(0.75)다.
  assert.equal(isPerfectShot(0.75, difficulty), true);
  assert.equal(isPerfectShot(0.77, difficulty), true);
  assert.equal(isPerfectShot(0.78, difficulty), false);
  assert.equal(isPerfectShot(0.72, difficulty), false);

  let total = 0;
  for (let streak = 1; streak <= 42; streak += 1) total += getShotPoints(true, streak);
  assert.equal(total, maxBasketballScore);
});

test("3연속 골부터 보너스를 주고 실패하면 연속 기록이 끊긴다", () => {
  let now = countdownMs;
  let state = basketballReducer({ phase: "ready" }, { type: "start", now: 0 });
  const shoot = (chargeMs: number) => {
    state = basketballReducer(state, { type: "pick", difficulty, side: "left", now });
    state = basketballReducer(state, { type: "press", now });
    now += chargeMs;
    state = basketballReducer(state, { type: "release", now });
    now += flightDurationMs + returnDurationMs;
    state = basketballReducer(state, { type: "tick", now });
    assert.equal(state.phase, "round");
    return { score: state.round.score, streak: state.round.streak };
  };
  const basketMs = 600;
  const perfectMs = 675;

  assert.deepEqual(shoot(basketMs), { score: 1, streak: 1 });
  assert.deepEqual(shoot(perfectMs), { score: 3, streak: 2 });
  assert.deepEqual(shoot(basketMs), { score: 5, streak: 3 });
  assert.deepEqual(shoot(perfectMs), { score: 8, streak: 4 });
  assert.deepEqual(shoot(100), { score: 8, streak: 0 });
  assert.deepEqual(shoot(basketMs), { score: 9, streak: 1 });
  assert.equal(state.phase, "round");
  assert.deepEqual(state.round.stats, { attempts: 6, baskets: 5, perfectShots: 2, bestStreak: 4 });
});

test("같은 공의 조건은 충전 취소와 일시정지 뒤에도 유지한다", () => {
  const hard = createShotDifficulty(1, () => 0);
  let state = basketballReducer({ phase: "ready" }, { type: "start", now: 0 });
  state = basketballReducer(state, { type: "pick", side: "right", difficulty: hard, now: 3000 });
  state = basketballReducer(state, { type: "press", now: 3000 });
  state = basketballReducer(state, { type: "cancel", now: 3050 });
  state = basketballReducer(state, { type: "pause", now: 3100 });
  state = basketballReducer(state, { type: "resume", now: 5000 });
  assert.equal(state.phase, "round");
  assert.deepEqual(state.round.heldBall?.difficulty, hard);
});
