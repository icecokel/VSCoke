"use client";

import { Fragment, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ShieldCheck, Sparkle, TriangleAlert } from "lucide-react";
import { GameConstants } from "./game-constants";
import { getSkyDropAdvice } from "./sky-drop-advice";
import { SkyDropEmblem, SkyDropTile } from "./sky-drop-block-art";
import {
  getSkyDropPlacement,
  isSkyDropColumnClosing,
  isSkyDropColumnInDanger,
  isSkyDropInDanger,
  type SkyDropBlock,
  type SkyDropState,
} from "./sky-drop-engine";
import { skyDropLaneKeys } from "./sky-drop-icons";
import styles from "./sky-drop.module.css";

interface SkyDropBoardProps {
  state: SkyDropState;
  /** 손가락이나 마우스로 누르는 순간. */
  onPress: (column: number) => void;
  /** 키보드와 보조 기술의 실행. */
  onSelect: (column: number) => void;
}

// 칸 크기가 곧 이동 단위라서 자리 이동을 translate 하나로 처리한다.
const cellStyle = (column: number, row: number): CSSProperties =>
  ({ "--column": column, "--row": row }) as CSSProperties;

const particleCount = 8;

const surpriseDurationMs = 650;

// 맞추는 데는 집히는 쪽 세 개면 충분하다. 높이 쌓인 열을 전부 읽으면 버튼 이름이 너무 길어진다.
const namedBlockCount = 3;

// 평소 표정은 한 번에 한 블록만, 이 간격마다 차례를 바꿔 한 번씩 짓는다. 모든 블록이 계속
// 움직이면 산만하고, 블록 수의 세 배만큼 애니메이션이 프레임마다 스타일을 다시 계산한다.
const glanceTurnMs = 5000;

// 경과 시간만으로 차례를 정해 일시정지·복원 뒤에도 같은 블록이 이어서 표정을 짓는다.
const glanceOrder = (blockId: number, turn: number): number =>
  Math.imul((blockId + 1) ^ Math.imul(turn + 1, 0x9e3779b1), 0x85ebca6b) >>> 0;

export const SkyDropBoard = ({ state, onPress, onSelect }: SkyDropBoardProps) => {
  const t = useTranslations("Game.skyDrop");
  const isPlaying = state.status === "playing";
  const isDanger = isSkyDropInDanger(state);
  const colorName = (block: SkyDropBlock) =>
    t(`colors.${GameConstants.BLOCK_PALETTE[block.color]}`);
  const roomLeft = (index: number) => GameConstants.MAX_STACK_HEIGHT - state.columns[index].length;
  const placements = state.columns.map((_, index) => getSkyDropPlacement(state, index));
  // 블록을 들었을 때는 놓아도 되는 열까지 빨갛게 보이면 피하게 된다. 끝나는 열만 경고한다.
  const isUrgent = (index: number) =>
    state.held ? placements[index] === "over" : roomLeft(index) <= 1;
  const isClosing = (index: number) => isSkyDropColumnClosing(state, index);
  // 화면의 착지 표시와 낭독기가 같은 문구를 쓴다. 평범한 자리는 따로 말하지 않는다.
  const describeLanding = (index: number) => {
    if (placements[index] === "match") return t("placeMatch");
    if (placements[index] === "over")
      return t(state.held?.column === index ? "returnOver" : "placeOver");
    if (isClosing(index)) return t("closing");
    return isSkyDropColumnInDanger(state.columns[index])
      ? t("room", { count: roomLeft(index) })
      : null;
  };
  const describeColumn = (column: SkyDropBlock[], index: number) => {
    const [first = "", second = "", third = ""] = column
      .slice(-namedBlockCount)
      .reverse()
      .map(colorName);
    const name = t("column", {
      number: index + 1,
      count: column.length,
      colors: column.length
        ? t("columnColors", {
            shown: Math.min(column.length, namedBlockCount),
            first,
            second,
            third,
          })
        : "",
      key: ["Q", "W", "E"][index],
    });
    const landing = describeLanding(index);
    return landing ? `${name}, ${landing}` : name;
  };
  const laneName = (index: number) => t(`lanes.${skyDropLaneKeys[index]}`);
  const advice = getSkyDropAdvice(state);
  const hint = t(advice.hint, { lane: advice.lane === undefined ? "" : laneName(advice.lane) });
  // 곧 막힐 열은 문구가 짚더라도 안전한 자리처럼 보이면 안 된다.
  const isAdvised = (index: number) => advice.lane === index && !isClosing(index);
  // 다음 조작이나 새 줄로 블록 자리가 바뀌면 지난 소멸 연출은 뒤로 물러난다.
  const isMatchPast =
    state.feedback?.kind !== "score" || state.match?.nextBlockId !== state.nextBlockId;
  const isReturnFatal = state.held !== null && placements[state.held.column] === "over";
  // 낭독기에는 방금 일어난 일만 알린다. 사라진 블록 정보는 곧 지워지므로 일어난 때의 문구를 보관한다.
  // 새 줄은 읽지 않지만, 위험해지거나 가득 찬 열이 달라지는 순간은 조작하지 않아도 알린다.
  const fullLanes = [0, 1, 2].filter(index => roomLeft(index) <= 0);
  const dangerKey = isDanger ? `danger-${fullLanes.join("")}` : "";
  const [announcement, setAnnouncement] = useState({
    feedbackId: state.feedback?.id,
    dangerKey,
    text: "",
  });
  const isNewFeedback = state.feedback?.id !== announcement.feedbackId;
  if (isNewFeedback || dangerKey !== announcement.dangerKey) {
    const { feedback, held, match } = state;
    const action = !isNewFeedback
      ? null
      : feedback?.kind === "pickup" && held
        ? t("pickedUp", { color: colorName(held.block) })
        : feedback?.kind === "score" && match
          ? t("cleared", { color: colorName(match.blocks[0]), points: match.points })
          : feedback?.kind === "putdown"
            ? t("putDown")
            : null;
    const [first = "", second = ""] = fullLanes.map(laneName);
    const full =
      fullLanes.length > 0 ? t("fullLanes", { count: fullLanes.length, first, second }) : null;
    const isNewDanger = isDanger && dangerKey !== announcement.dangerKey;
    setAnnouncement({
      feedbackId: feedback?.id,
      dangerKey,
      text:
        action || isNewDanger
          ? [full, action, isNewDanger && !held ? hint : null].filter(Boolean).join(" ")
          : isNewFeedback
            ? ""
            : announcement.text,
    });
  }
  const blocks = state.columns.flatMap((column, columnIndex) =>
    column.map((block, row) => ({ ...block, column: columnIndex, row, held: false })),
  );
  if (state.held) {
    blocks.push({
      ...state.held.block,
      column: state.held.column,
      row: state.columns[state.held.column].length,
      held: true,
    });
  }
  const glanceTurn = Math.floor(state.elapsedMs / glanceTurnMs);
  const glancingBlock = blocks.reduce<(typeof blocks)[number] | undefined>(
    (chosen, block) =>
      !chosen || glanceOrder(block.id, glanceTurn) < glanceOrder(chosen.id, glanceTurn)
        ? block
        : chosen,
    undefined,
  );

  return (
    <div inert={!isPlaying} className={styles.playfield} data-testid="sky-drop-playfield">
      <div
        className={styles.board}
        data-testid="sky-drop-board"
        data-paused={!isPlaying}
        data-danger={isDanger}
        data-match-past={isMatchPast}
        data-flow-ignore
      >
        <div className={styles.lanes}>
          {state.columns.map((column, index) => (
            <button
              key={index}
              type="button"
              disabled={!isPlaying}
              onPointerDown={event => {
                if (event.button === 0) onPress(index);
              }}
              onClick={() => onSelect(index)}
              aria-label={describeColumn(column, index)}
              aria-pressed={state.held?.column === index}
              aria-keyshortcuts={["Q", "W", "E"][index]}
              data-testid={`sky-drop-column-${index}`}
              data-count={column.length}
              data-danger={isSkyDropColumnInDanger(column)}
              data-room={roomLeft(index)}
              data-target={state.held !== null && state.held.column !== index}
              className={styles.lane}
            />
          ))}
        </div>
        <div className={styles.pieces} aria-hidden="true">
          <div className={styles.deadline} />
          {state.held &&
            state.columns.map(
              (column, index) =>
                index !== state.held!.column && (
                  <span
                    key={`landing-${index}`}
                    className={`${styles.cell} ${styles.landing}`}
                    data-placement={placements[index]}
                    data-closing={isClosing(index)}
                    data-advised={isAdvised(index)}
                    data-secondary={
                      advice.isRescue && placements[index] === "match" && !isAdvised(index)
                    }
                    style={cellStyle(index, column.length)}
                  >
                    <i />
                    {/* 꽉 찬 열은 아래 배지와 겹친다. 살리는 소멸이 따로 있으면 그쪽에만 표시한다. */}
                    {placements[index] === "match" &&
                      roomLeft(index) > 0 &&
                      (!advice.isRescue || advice.lane === index) && <Sparkle />}
                    {isClosing(index) && <TriangleAlert />}
                    {isAdvised(index) && placements[index] === "safe" && <ArrowDown />}
                  </span>
                ),
            )}
          {blocks.map(block => {
            const expression =
              block.surprisedAt !== undefined &&
              state.elapsedMs - block.surprisedAt < surpriseDurationMs
                ? "surprised"
                : "idle";
            return (
              <span
                key={block.id}
                data-testid="sky-drop-block"
                data-color={block.color}
                data-column={block.column}
                data-row={block.row}
                data-held={block.held}
                data-low={block.row >= GameConstants.MAX_STACK_HEIGHT - 1}
                data-placement={block.held ? placements[block.column] : undefined}
                data-matching={
                  placements[block.column] === "match" &&
                  (!advice.isRescue || advice.lane === block.column) &&
                  block.row >= state.columns[block.column].length - 2
                }
                data-expression={expression}
                data-glancing={block.id === glancingBlock?.id}
                className={`${styles.cell} ${styles.block}`}
                style={cellStyle(block.column, block.row)}
              >
                <SkyDropTile color={block.color} expression={expression} />
              </span>
            );
          })}
          {state.match && (
            <Fragment key={state.match.id}>
              {state.match.blocks.map((block, row) => (
                <span
                  key={block.id}
                  className={`${styles.cell} ${styles.matched}`}
                  data-expression="happy"
                  style={cellStyle(state.match!.column, state.match!.row + row)}
                >
                  <SkyDropTile color={block.color} expression="happy" />
                </span>
              ))}
              <span
                className={`${styles.cell} ${styles.burst}`}
                data-tone={GameConstants.BLOCK_PALETTE[state.match.blocks[0].color]}
                style={cellStyle(state.match.column, state.match.row + 1)}
              >
                {Array.from({ length: particleCount }, (_, index) => (
                  <i
                    key={index}
                    style={
                      { "--angle": `${(index * 360) / particleCount + 14}deg` } as CSSProperties
                    }
                  >
                    <SkyDropEmblem color={state.match!.blocks[0].color} />
                  </i>
                ))}
              </span>
              <span
                className={`${styles.cell} ${styles.points}`}
                style={cellStyle(state.match.column, state.match.row + 1)}
              >
                <b>+{state.match.points}</b>
              </span>
            </Fragment>
          )}
          <div className={styles.feet}>
            {["Q", "W", "E"].map((key, index) => (
              <span key={key} data-under-held={isReturnFatal && state.held?.column === index}>
                <kbd className={styles.key} data-active={state.held?.column === index}>
                  {key}
                </kbd>
                {isSkyDropColumnInDanger(state.columns[index]) && (
                  <span
                    className={styles.room}
                    data-placement={placements[index]}
                    data-urgent={isUrgent(index)}
                    data-closing={isClosing(index)}
                    data-rescue={advice.isRescue && advice.lane === index}
                  >
                    {placements[index] === "match" ? (
                      advice.isRescue && advice.lane === index ? (
                        <ShieldCheck />
                      ) : (
                        <Sparkle />
                      )
                    ) : (
                      (isUrgent(index) || isClosing(index)) && <TriangleAlert />
                    )}
                    <span>{describeLanding(index)}</span>
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className={styles.hint} data-tone={advice.tone}>
        {hint}
      </p>
      {/* 안내 문구를 조작할 때마다 다시 읽지 않도록, 알림은 따로 두고 색과 결과만 짧게 전한다.
          놓을 곳이 정해지거나 막히는 때는 화면과 같은 안내와 막힌 열을 색에 이어 전한다. */}
      <p className="sr-only" role="status">
        {state.held && advice.hint !== "placeHint"
          ? [
              t("heldStatus", { color: colorName(state.held.block), advice: hint }),
              ...advice.risks.map(risk => t(`risks.${risk.kind}`, { lane: laneName(risk.lane) })),
            ].join(" ")
          : announcement.text}
      </p>
    </div>
  );
};
