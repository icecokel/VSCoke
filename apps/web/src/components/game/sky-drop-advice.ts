import { GameConstants } from "./game-constants";
import {
  getSkyDropPlacement,
  isSkyDropColumnClosing,
  isSkyDropInDanger,
  type SkyDropState,
} from "./sky-drop-engine";

/** 지금 판에서 권할 행동. lane은 문구가 짚어 주는 열이다. */
export interface SkyDropAdvice {
  hint:
    | "pickHint"
    | "matchReadyHint"
    | "unloadHint"
    | "dangerHint"
    | "placeHint"
    | "placeMatchHint"
    | "rescueHint"
    | "placeLaneHint"
    | "returnOverMatchHint"
    | "returnOnlyHint"
    | "returnSoonHint"
    | "returnMixedHint"
    | "returnOverHint"
    | "returnOverLaneHint"
    | "returnClosingHint"
    | "returnClosingLaneHint"
    | "lastLaneHint"
    | "allClosingHint"
    | "noRoomHint";
  tone: "default" | "holding" | "danger";
  lane?: number;
  /** 안내 문구에 담기지 않은, 지금 놓으면 끝나거나 곧 막히는 열. */
  risks: { lane: number; kind: "over" | "closing" }[];
  /** 권한 소멸이 가득 찬 열을 비워, 다음 줄이 내려와도 판을 살리는지. */
  isRescue: boolean;
}

// covers는 문구가 이미 막혔거나 막힌다고 말한 열이다. 나머지 위험만 따로 전한다.
type Hint = Pick<SkyDropAdvice, "hint" | "tone" | "lane"> & { covers?: number[] };

const lanes = [0, 1, 2];

const isFullLane = ({ columns }: SkyDropState, lane: number): boolean =>
  columns[lane].length >= GameConstants.MAX_STACK_HEIGHT;

const getPickHint = (state: SkyDropState): Hint => {
  if (!isSkyDropInDanger(state)) return { hint: "pickHint", tone: "default" };
  const { columns } = state;
  const isFull = (lane: number) => isFullLane(state, lane);
  const hasFullLane = lanes.some(isFull);
  // 짝이 있어도 다른 열 맨 아래에 같은 색이 없으면 당장 맞출 수 없다. 실제로 놓아 보고 판단한다.
  // 꽉 찬 열이 있으면 그 열을 비우지 못하는 소멸로는 다음 줄을 버틸 수 없다.
  const matches = lanes.flatMap(from => {
    const block = columns[from].at(-1);
    if (!block) return [];
    const held = { block, column: from };
    return lanes
      .filter(to => getSkyDropPlacement({ held, columns }, to) === "match")
      .map(to => [from, to]);
  });
  const canMatch =
    matches.length > 0 &&
    matches.every(moved => lanes.every(lane => !isFull(lane) || moved.includes(lane)));
  if (canMatch) return { hint: "matchReadyHint", tone: "danger" };
  const canUnload = hasFullLane && !lanes.every(isFull);
  return { hint: canUnload ? "unloadHint" : "dangerHint", tone: "danger" };
};

const getHeldHint = (state: SkyDropState, home: number): Hint => {
  const placements = lanes.map(lane => getSkyDropPlacement(state, lane));
  const closing = lanes.filter(lane => isSkyDropColumnClosing(state, lane));
  const lasting = lanes.filter(lane => placements[lane] === "safe" && !closing.includes(lane));
  const others = lanes.filter(lane => lane !== home);
  const targets = lasting.filter(lane => lane !== home);
  const isHomeLasting = lasting.includes(home);
  const isHomeOver = placements[home] === "over";
  const tone = isHomeLasting ? "holding" : "danger";

  // 맞출 곳이 여럿이면 가장 높은 열을 비워야 다음 줄에 다른 열이 넘치지 않는다.
  const [matchLane] = lanes
    .filter(target => placements[target] === "match")
    .sort((a, b) => state.columns[b].length - state.columns[a].length);
  if (matchLane !== undefined)
    // 들고 있는 사이 새 줄이 내려와 원래 열이 차면, 되돌리기도 게임을 끝낸다.
    return isHomeOver
      ? { hint: "returnOverMatchHint", tone, lane: matchLane, covers: [home] }
      : { hint: "placeMatchHint", tone, lane: matchLane };

  if (isHomeLasting) {
    if (targets.length === 2) return { hint: "placeHint", tone };
    if (targets.length === 1) return { hint: "placeLaneHint", tone, lane: targets[0] };
    if (closing.length === 0) return { hint: "returnOnlyHint", tone, covers: others };
    // 이미 끝나는 열과 곧 막힐 열은 급한 정도가 다르다. 섞여 있으면 열마다 따로 전한다.
    return closing.length === 2
      ? { hint: "returnSoonHint", tone: "danger", covers: others }
      : { hint: "returnMixedHint", tone: "danger" };
  }

  if (targets.length === 0) {
    if (closing.length === 0) return { hint: "noRoomHint", tone, covers: lanes };
    return closing.length === 1
      ? { hint: "lastLaneHint", tone, lane: closing[0], covers: closing }
      : { hint: "allClosingHint", tone, covers: closing };
  }
  if (targets.length === 1)
    return {
      hint: isHomeOver ? "returnOverLaneHint" : "returnClosingLaneHint",
      tone,
      lane: targets[0],
      covers: [home],
    };
  return { hint: isHomeOver ? "returnOverHint" : "returnClosingHint", tone, covers: [home] };
};

/** 화면 안내와 낭독기가 함께 쓰는 다음 행동. 다음 줄이 내려온 뒤에도 버티는 자리만 권한다. */
export const getSkyDropAdvice = (state: SkyDropState): SkyDropAdvice => {
  if (!state.held) return { ...getPickHint(state), risks: [], isRescue: false };
  const { covers = [], ...advice } = getHeldHint(state, state.held.column);
  const risks = lanes
    .filter(lane => !covers.includes(lane))
    .flatMap((lane): SkyDropAdvice["risks"] => {
      if (getSkyDropPlacement(state, lane) === "over") return [{ lane, kind: "over" }];
      return isSkyDropColumnClosing(state, lane) ? [{ lane, kind: "closing" }] : [];
    });
  const isRescue =
    advice.lane !== undefined &&
    getSkyDropPlacement(state, advice.lane) === "match" &&
    lanes.every(lane => isFullLane(state, lane) === (lane === advice.lane));
  return isRescue
    ? { ...advice, hint: "rescueHint", risks, isRescue }
    : { ...advice, risks, isRescue };
};
