"use client";

import { useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { GameConstants } from "./game-constants";
import { SkyDropBlockFace } from "./sky-drop-block-face";
import { isSkyDropInDanger, type SkyDropBlock, type SkyDropState } from "./sky-drop-engine";
import styles from "./sky-drop.module.css";

interface SkyDropBoardProps {
  state: SkyDropState;
  onSelect: (column: number) => void;
}

const blockStyle = (column: number, row: number, block: SkyDropBlock): CSSProperties => ({
  left: `calc(${column} * (100% + 8px) / 3)`,
  top: `${(row / 13) * 100}%`,
  backgroundColor: GameConstants.BLOCK_PALETTE[block.color],
});

const surpriseDurationMs = 650;

// GameConstants.BLOCK_PALETTE와 같은 순서로 색 이름(Game.skyDrop.colors의 키)을 지정한다.
const colorKeys = ["coral", "orange", "yellow", "teal", "sky", "blue", "white", "red"] as const;

// 맞추는 데는 집히는 쪽 세 개면 충분하다. 높이 쌓인 열을 전부 읽으면 버튼 이름이 너무 길어진다.
const namedBlockCount = 3;

// 평소 표정은 한 번에 한 블록만, 이 간격마다 차례를 바꿔 한 번씩 짓는다. 모든 블록이 계속
// 움직이면 산만하고, 블록 수의 세 배만큼 애니메이션이 프레임마다 스타일을 다시 계산한다.
const glanceTurnMs = 5000;

// 경과 시간만으로 차례를 정해 일시정지·복원 뒤에도 같은 블록이 이어서 표정을 짓는다.
const glanceOrder = (blockId: number, turn: number): number =>
  Math.imul((blockId + 1) ^ Math.imul(turn + 1, 0x9e3779b1), 0x85ebca6b) >>> 0;

export const SkyDropBoard = ({ state, onSelect }: SkyDropBoardProps) => {
  const t = useTranslations("Game.skyDrop");
  const game = useTranslations("Game");
  const isPlaying = state.status === "playing";
  const isDanger = isSkyDropInDanger(state);
  const colorName = (block: SkyDropBlock) => t(`colors.${colorKeys[block.color]}`);
  const describeColumn = (column: SkyDropBlock[], index: number) => {
    const [first = "", second = "", third = ""] = column
      .slice(-namedBlockCount)
      .reverse()
      .map(colorName);
    return t("column", {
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
  };
  // 낭독기에는 방금 일어난 일만 알린다. 사라진 블록 정보는 곧 지워지므로 일어난 때의 문구를 보관한다.
  const [announcement, setAnnouncement] = useState({ feedbackId: state.feedback?.id, text: "" });
  if (state.feedback && state.feedback.id !== announcement.feedbackId) {
    const { feedback, held, match } = state;
    setAnnouncement({
      feedbackId: feedback.id,
      text:
        feedback.kind === "pickup" && held
          ? t("pickedUp", { color: colorName(held.block) })
          : feedback.kind === "score" && match
            ? t("cleared", { color: colorName(match.blocks[0]), points: match.points })
            : feedback.kind === "putdown"
              ? t("putDown")
              : "",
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
    <div
      className={`${styles.playfield} flex min-h-0 flex-1 flex-col`}
      data-testid="sky-drop-playfield"
    >
      <div
        className={`${styles.board} ${isDanger ? styles.danger : ""}`}
        data-testid="sky-drop-board"
        data-paused={!isPlaying}
        data-flow-ignore
      >
        <div className="absolute inset-0 grid grid-cols-3 gap-2">
          {state.columns.map((column, index) => (
            <button
              key={index}
              type="button"
              disabled={!isPlaying}
              onClick={() => onSelect(index)}
              aria-label={describeColumn(column, index)}
              aria-pressed={state.held?.column === index}
              aria-keyshortcuts={["Q", "W", "E"][index]}
              data-testid={`sky-drop-column-${index}`}
              data-count={column.length}
              className="touch-manipulation rounded-xl border border-border bg-muted/25 outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default"
            />
          ))}
        </div>
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {blocks.map(block => (
            <span
              key={block.id}
              data-testid="sky-drop-block"
              data-color={block.color}
              data-column={block.column}
              data-row={block.row}
              data-held={block.held}
              data-expression={
                block.surprisedAt !== undefined &&
                state.elapsedMs - block.surprisedAt < surpriseDurationMs
                  ? "surprised"
                  : "idle"
              }
              data-glancing={block.id === glancingBlock?.id}
              className={`${styles.tile} ${styles.block} ${block.held ? styles.held : ""}`}
              style={blockStyle(block.column, block.row, block)}
            >
              <SkyDropBlockFace color={block.color} />
            </span>
          ))}
          {state.match?.blocks.map((block, row) => (
            <span
              key={`matched-${state.match!.id}-${block.id}`}
              className={`${styles.tile} ${styles.block} ${styles.matched}`}
              data-expression="happy"
              style={blockStyle(state.match!.column, state.match!.row + row, block)}
            >
              <SkyDropBlockFace color={block.color} />
            </span>
          ))}
          {state.match && (
            <span
              key={state.match.id}
              className={styles.points}
              style={{
                left: `${((state.match.column + 0.5) * 100) / 3}%`,
                top: `${Math.min(80, (state.match.row * 100) / 13)}%`,
              }}
            >
              +{state.match.points}
            </span>
          )}
          <div className={styles.deadline} />
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
        <span className={isDanger ? "font-semibold text-destructive" : ""}>{game("deadline")}</span>
        <span>{t("limit", { count: GameConstants.MAX_STACK_HEIGHT })}</span>
      </div>
      <div className={`${styles.controls} flex shrink-0 flex-col`}>
        <div className="mt-2 grid grid-cols-3 gap-2" aria-hidden="true">
          {["Q", "W", "E"].map((key, index) => (
            <div
              key={key}
              className="flex items-center justify-center gap-2 rounded-lg border border-border py-2 text-xs text-muted-foreground"
            >
              <kbd className="font-mono font-semibold text-foreground">{key}</kbd>
              <span>
                {state.columns[index].length} / {GameConstants.MAX_STACK_HEIGHT}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 min-h-10 text-center text-xs leading-5 text-muted-foreground">
          {state.held ? t("placeHint") : t("pickHint")}
          <span className="block">{t("keyboardHint")}</span>
        </p>
        {/* 안내 문구를 조작할 때마다 다시 읽지 않도록, 알림은 따로 두고 색과 결과만 짧게 전한다. */}
        <p className="sr-only" role="status">
          {announcement.text}
        </p>
      </div>
    </div>
  );
};
