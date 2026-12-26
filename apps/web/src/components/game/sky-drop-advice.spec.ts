import assert from "node:assert/strict";
import { test } from "node:test";
import { getSkyDropAdvice } from "./sky-drop-advice";
import {
  createSkyDropState,
  findSkyDropOverflows,
  getSkyDropPlacement,
  skyDropReducer,
  type SkyDropState,
} from "./sky-drop-engine";

const stripes = (length: number) => Array.from({ length }, (_, index) => index % 2);
const board = (columns: number[][], elapsedMs = 0): SkyDropState => {
  let id = 100;
  return {
    ...skyDropReducer(createSkyDropState(), { type: "start", seed: 7, now: 0 }),
    columns: columns.map(column => column.map(color => ({ id: id++, color }))),
    nextBlockId: 1000,
    elapsedMs,
    lastTickAt: elapsedMs,
  };
};
const choose = (state: SkyDropState, column: number) =>
  skyDropReducer(state, { type: "select", column, now: state.lastTickAt });
// 첫 줄은 3초에 내려온다. 이 시각에는 한 칸 남은 열이 모두 곧 막힌다.
const closingAt = 2900;

test("Sky Drop 안내는 두 목적지가 곧 막히면 되돌리기를 권한다", () => {
  const columns = [[...stripes(10), 2], stripes(11), stripes(11)];
  assert.deepEqual(getSkyDropAdvice(choose(board(columns), 0)).hint, "placeHint");
  assert.deepEqual(getSkyDropAdvice(choose(board(columns, closingAt), 0)), {
    hint: "returnSoonHint",
    tone: "danger",
    risks: [],
    isRescue: false,
  });
});

test("Sky Drop 안내는 맞출 곳이 둘이면 다음 줄에도 판이 버티는 쪽을 권한다", () => {
  // 양쪽 모두 노랑 셋이 되지만, 왼쪽을 맞추면 꽉 찬 오른쪽이 다음 줄에 넘친다.
  let state = skyDropReducer(createSkyDropState(), { type: "start", seed: 368, now: 0 });
  for (const [now, column] of [
    [24_000, 1],
    [24_300, 2],
    [25_900, 1],
  ])
    state = skyDropReducer(state, { type: "select", column, now });
  assert.deepEqual(
    state.columns.map(column => column.length),
    [11, 9, 12],
  );
  assert.equal(getSkyDropPlacement(state, 0), "match");
  assert.equal(getSkyDropAdvice(state).lane, 2);
  assert.equal(getSkyDropAdvice(state).hint, "rescueHint");
  assert.equal(getSkyDropAdvice(state).isRescue, true);
  const place = (column: number) =>
    skyDropReducer(skyDropReducer(state, { type: "select", column, now: 26_200 }), {
      type: "tick",
      now: 26_300,
    }).status;
  assert.deepEqual([place(0), place(2)], ["over", "playing"]);
});

test("Sky Drop 안내는 맞출 곳이 그대로여도 다른 열이 막히는 변화를 알린다", () => {
  let state = skyDropReducer(createSkyDropState(), { type: "start", seed: 22, now: 0 });
  state = skyDropReducer(state, { type: "select", column: 1, now: 24_900 });
  const at = (now: number) => getSkyDropAdvice(skyDropReducer(state, { type: "tick", now }));
  assert.deepEqual(at(24_900).risks, []);
  assert.deepEqual(at(25_900).risks, [{ lane: 2, kind: "closing" }]);
  assert.deepEqual(at(26_300).risks, [{ lane: 2, kind: "over" }]);
  assert.deepEqual(
    [24_900, 25_900, 26_300].map(now => at(now).lane),
    [0, 0, 0],
  );
});

test("Sky Drop 안내는 이미 끝나는 열과 곧 막힐 열이 섞이면 열마다 위험을 전한다", () => {
  const start = skyDropReducer(createSkyDropState(), { type: "start", seed: 0, now: 0 });
  const play = (moves: [number, number][], until: number) =>
    skyDropReducer(
      moves.reduce(
        (state, [now, column]) => skyDropReducer(state, { type: "select", column, now }),
        start,
      ),
      { type: "tick", now: until },
    );
  const moved: [number, number][] = [
    [24_000, 0],
    [24_300, 1],
  ];
  const last = getSkyDropAdvice(play([...moved, [25_900, 1]], 28_300));
  assert.deepEqual([last.hint, last.lane], ["lastLaneHint", 0]);
  assert.deepEqual(last.risks, [
    { lane: 1, kind: "over" },
    { lane: 2, kind: "over" },
  ]);
  const mixed = getSkyDropAdvice(play([...moved, [25_900, 0]], 25_900));
  assert.equal(mixed.hint, "returnMixedHint");
  assert.deepEqual(mixed.risks, [
    { lane: 1, kind: "over" },
    { lane: 2, kind: "closing" },
  ]);
});

test("Sky Drop 안내는 남은 자리와 소멸할 자리를 열 이름으로 짚는다", () => {
  const advise = (columns: number[][], elapsedMs = closingAt) => {
    const { hint, lane } = getSkyDropAdvice(choose(board(columns, elapsedMs), 0));
    return [hint, lane];
  };
  const [ten, eleven, twelve] = [stripes(10), stripes(11), stripes(12)];
  assert.deepEqual(advise([[...ten, 2], eleven, ten]), ["placeLaneHint", 2]);
  assert.deepEqual(advise([[...ten, 2], twelve, twelve]), ["returnOnlyHint", undefined]);
  assert.deepEqual(advise([[...eleven, 2], ten, ten]), ["returnClosingHint", undefined]);
  assert.deepEqual(advise([[...eleven, 2], eleven, ten]), ["returnClosingLaneHint", 2]);
  assert.deepEqual(advise([[...eleven, 2], eleven, twelve]), ["allClosingHint", undefined]);
  assert.deepEqual(advise([[...eleven, 2], eleven, [...ten, 2, 2]]), ["rescueHint", 2]);
  assert.deepEqual(advise([[...eleven, 2], [2], [3]], 0), ["placeHint", undefined]);
});

test("Sky Drop 위험 안내는 지금 맞출 수 있을 때만 맞추라고 한다", () => {
  const advise = (columns: number[][]) => getSkyDropAdvice(board(columns)).hint;
  assert.equal(advise([[2, 2], [3], [4]]), "pickHint");
  assert.equal(advise([[...stripes(9), 2, 2], stripes(10), [...stripes(9), 2]]), "matchReadyHint");
  // 빨강 둘이 있어도 다른 열 맨 아래에 빨강이 없다.
  assert.equal(advise([[...stripes(9), 2, 2], stripes(10), stripes(9)]), "dangerHint");
  assert.equal(advise([[...stripes(10), 2, 2], stripes(10), stripes(11)]), "unloadHint");
  // 다른 두 열을 맞춰도 꽉 찬 열은 그대로라 다음 줄에 끝난다.
  assert.equal(advise([stripes(12), [2, 2], [3, 2]]), "unloadHint");
  assert.equal(advise([stripes(12), stripes(12), stripes(12)]), "dangerHint");
});

test("Sky Drop 안내대로 놓은 열은 실제 판에서 다음 줄이 내려온 뒤에도 넘치지 않는다", () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 400; seed += 1) {
    let state = skyDropReducer(createSkyDropState(), { type: "start", seed, now: 0 });
    let random = seed + 1;
    // 줄이 내려오는 시각 앞뒤를 고루 지나도록 어긋난 간격으로 아무 열이나 누른다.
    while (state.status === "playing") {
      const now = state.lastTickAt + 230 + (seed % 90);
      state = skyDropReducer(state, { type: "tick", now });
      if (state.status !== "playing") break;
      const { hint, lane } = getSkyDropAdvice(state);
      seen.add(hint);
      // 다음 줄이 내려온 뒤 세 열이 모두 버티는지. 권한 열만 보면 다른 열이 넘치는 것을 놓친다.
      const keepsBoard = (column: number) => {
        const placed = choose(state, column);
        return !findSkyDropOverflows({
          columns: placed.columns.map(blocks => [...blocks, blocks[0] ?? { id: -1, color: 0 }]),
        }).length;
      };
      const survives = (column: number) => {
        const placed = choose(state, column);
        const next = skyDropReducer(placed, { type: "tick", now: placed.lastTickAt + 800 });
        return !findSkyDropOverflows(next).includes(column);
      };
      if (state.held) {
        const home = state.held.column;
        const others = [0, 1, 2].filter(column => column !== home);
        // 마지막 자리 안내는 버틴다는 약속이 아니라 곧 막힌다는 경고다.
        if (hint === "lastLaneHint") assert.ok(![0, 1, 2].some(survives), `${seed} ${hint}`);
        else if (lane !== undefined && [0, 1, 2].some(keepsBoard))
          assert.ok(keepsBoard(lane), `${seed} ${hint}`);
        if (lane !== undefined && hint !== "lastLaneHint")
          assert.ok(survives(lane), `${seed} ${hint}`);
        else if (/^place|^returnOver|^returnClosing/.test(hint))
          assert.ok(others.every(survives), `${seed} ${hint}`);
        if (/^placeHint|^placeLane|^returnOnly|^returnSoon/.test(hint))
          assert.ok(survives(home), `${seed} ${hint}`);
        if (/Match|rescue/.test(hint)) assert.equal(getSkyDropPlacement(state, lane!), "match");
      } else if (hint === "matchReadyHint") {
        const results = [0, 1, 2].flatMap(from =>
          [0, 1, 2].map(to => getSkyDropPlacement(choose(state, from), to)),
        );
        assert.ok(results.includes("match"), `${seed} ${hint}`);
      }
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      if (random % 5 < 2) state = choose(state, (random >>> 8) % 3);
    }
  }
  // 판이 실제로 위험한 안내까지 거쳤는지 확인한다.
  for (const hint of ["returnSoonHint", "returnOverLaneHint", "matchReadyHint", "unloadHint"])
    assert.ok(seen.has(hint), hint);
});
