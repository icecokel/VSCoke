import assert from "node:assert/strict";
import { test } from "node:test";
import {
  basketballReducer,
  countdownMs,
  deadlineMs,
  flightDurationMs,
  type BasketballAction,
  type BasketballState,
} from "./arcade-basketball-engine";
import { getBasketballCues } from "./basketball-cues";

const difficulty = { startSegment: 13, segmentCount: 4, chargeDurationMs: 900 };

const createPlayer = () => {
  let state: BasketballState = { phase: "ready" };
  return (action: BasketballAction) => {
    const next = basketballReducer(state, action);
    const cues = getBasketballCues(state, next);
    state = next;
    return cues;
  };
};

const shoot = (play: ReturnType<typeof createPlayer>, now: number, chargeMs: number) => {
  assert.deepEqual(play({ type: "pick", side: "left", difficulty, now }), [{ kind: "pickup" }]);
  assert.deepEqual(play({ type: "press", now }), []);
  assert.deepEqual(play({ type: "release", now: now + chargeMs }), [{ kind: "throw" }]);
  return now + chargeMs + flightDurationMs;
};

test("카운트다운은 1초마다, 시작과 판정은 한 번씩만 알린다", () => {
  const play = createPlayer();
  assert.deepEqual(play({ type: "start", now: 0 }), [{ kind: "countdown" }]);
  assert.deepEqual(play({ type: "tick", now: 500 }), []);
  assert.deepEqual(play({ type: "tick", now: 1_000 }), [{ kind: "countdown" }]);
  assert.deepEqual(play({ type: "tick", now: 2_000 }), [{ kind: "countdown" }]);
  assert.deepEqual(play({ type: "tick", now: countdownMs }), [{ kind: "start" }]);

  let resolvedAt = shoot(play, countdownMs, 675);
  assert.deepEqual(play({ type: "tick", now: resolvedAt }), [
    { kind: "score", streak: 1, isPerfect: true },
  ]);
  assert.deepEqual(play({ type: "tick", now: resolvedAt + 16 }), []);
  play({ type: "tick", now: 6_000 });
  resolvedAt = shoot(play, 6_000, 100);
  assert.deepEqual(play({ type: "tick", now: resolvedAt }), [{ kind: "rim" }]);
  play({ type: "tick", now: 9_000 });
  resolvedAt = shoot(play, 9_000, 900);
  assert.deepEqual(play({ type: "tick", now: resolvedAt }), [{ kind: "board" }]);
});

test("종료 부저는 시간이 다 된 순간 울리고 남은 공의 득점은 따로 알린다", () => {
  const play = createPlayer();
  play({ type: "start", now: 0 });
  play({ type: "tick", now: deadlineMs - 700 });
  const resolvedAt = shoot(play, deadlineMs - 700, 600);
  assert.deepEqual(play({ type: "tick", now: deadlineMs }), [{ kind: "finish" }]);
  assert.deepEqual(play({ type: "tick", now: resolvedAt }), [
    { kind: "score", streak: 1, isPerfect: false },
  ]);
});

test("일시정지와 재개, 결과 복원은 소리를 내지 않는다", () => {
  const play = createPlayer();
  play({ type: "start", now: 0 });
  assert.deepEqual(play({ type: "pause", now: 100 }), []);
  assert.deepEqual(play({ type: "resume", now: 5_000 }), []);
  const restore = createPlayer();
  assert.deepEqual(restore({ type: "restore-result", score: 3, stats: null }), []);
});
