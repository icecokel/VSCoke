import { useState } from "react";
import { useTranslations } from "next-intl";
import { LetterStatus } from "@/lib/wordle/wordle-logic";
import { WordleTile } from "./wordle-tile";
import { resolveWordleTileLabel } from "./wordle-tile-label";
import styles from "./wordle.module.css";

interface WordleBoardProps {
  guesses: string[];
  history: LetterStatus[][];
  currentGuess: string;
  turn: number;
}

export function WordleBoard({ guesses, history, currentGuess, turn }: WordleBoardProps) {
  const t = useTranslations("Game");
  // 복원한 판의 이전 줄까지 다시 읽지 않도록, 보드가 화면에 나온 뒤 새로 판정된 줄만 알린다.
  const [initialTurn] = useState(turn);
  const announcedRow = turn > initialTurn ? turn - 1 : undefined;

  return (
    <>
      {/* 사용 가능한 가로·세로 중 작은 쪽으로 30칸 전체를 맞춘다. */}
      <div className={styles.board} data-testid="wordle-board">
        {/* 6줄 보드를 하나의 div로 묶어 고정 gap 유지 */}
        <div className="h-full w-full grid grid-rows-6 gap-2">
          {/* 모든 6줄을 렌더링 (gap은 항상 동일) */}
          {Array.from({ length: 6 }).map((_, rowIndex) => {
            // 완료된 행 (결과 표시)
            if (rowIndex < turn) {
              const guess = guesses[rowIndex];
              const rowStatus = history[rowIndex];
              return (
                <div key={rowIndex} className="grid grid-cols-5 gap-2">
                  {guess.split("").map((letter, j) => (
                    <WordleTile
                      key={j}
                      letter={letter}
                      status={rowStatus[j]}
                      index={j}
                      label={resolveWordleTileLabel(letter, rowStatus[j], t)}
                    />
                  ))}
                </div>
              );
            }

            // 현재 입력 중인 행
            if (rowIndex === turn) {
              return (
                <div key={rowIndex} className="grid grid-cols-5 gap-2">
                  {Array.from({ length: 5 }).map((_, j) => (
                    <WordleTile
                      key={j}
                      letter={currentGuess[j]}
                      label={resolveWordleTileLabel(currentGuess[j], undefined, t)}
                    />
                  ))}
                </div>
              );
            }

            // 빈 행 (미래)
            return (
              <div key={rowIndex} className="grid grid-cols-5 gap-2">
                {Array.from({ length: 5 }).map((_, j) => (
                  <WordleTile key={j} label={resolveWordleTileLabel(undefined, undefined, t)} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <div role="status" className="sr-only" data-testid="wordle-row-announcement">
        {announcedRow !== undefined &&
          guesses[announcedRow]
            .split("")
            .map((letter, j) => (
              <p key={`${announcedRow}-${j}`}>
                {resolveWordleTileLabel(letter, history[announcedRow][j], t)}
              </p>
            ))}
      </div>
    </>
  );
}
