import { useId } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { LetterStatus } from "@/lib/wordle/wordle-logic";
import { Delete, CornerDownLeft } from "lucide-react";
import { resolveWordleTileLabel } from "./wordle-tile-label";
import styles from "./wordle.module.css";

interface WordleKeyboardProps {
  onKey: (key: string) => void;
  usedKeys: Record<string, LetterStatus>;
  disabled: boolean;
}

export function WordleKeyboard({ onKey, usedKeys, disabled }: WordleKeyboardProps) {
  const t = useTranslations("Game");
  const descriptionId = useId();
  const rows = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["Enter", "Z", "X", "C", "V", "B", "N", "M", "Backspace"],
  ];

  return (
    // 키보드 높이: 최대 160px, 최소 키 36px * 3행 + gap = 약 120px
    // 글자 입력은 사용자 흐름 로그에 남기지 않는다(data-flow-ignore).
    <div
      data-flow-ignore
      className="w-full h-[min(30vh,160px)] min-h-[120px] flex flex-col gap-1.5"
    >
      {rows.map((row, i) => (
        <div key={i} className="flex-1 flex justify-center gap-1 touch-manipulation min-h-9">
          {row.map(key => {
            const status = usedKeys[key];
            const isSpecial = key.length > 1;

            return (
              <button
                key={key}
                aria-label={key}
                aria-describedby={status ? `${descriptionId}-${key}` : undefined}
                disabled={disabled}
                onClick={event => {
                  // 포인터 조작 뒤에는 바로 물리 키보드로 이어간다. Tab·Enter·Space 포커스는 보존한다.
                  if (event.detail > 0) event.currentTarget.blur();
                  onKey(key);
                }}
                className={cn(
                  styles.key,
                  "flex h-full min-h-9 cursor-pointer items-center justify-center rounded font-bold uppercase transition-all select-none enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
                  "text-xs sm:text-sm",
                  isSpecial ? "flex-[1.25] px-1 sm:px-2" : "flex-1",
                  // 기본 배경색
                  !status && "bg-gray-700 enabled:hover:bg-gray-600 text-white",
                  // 상태별 배경색
                  status === "absent" && "bg-zinc-600 text-white",
                  status === "present" && "bg-yellow-600 text-white",
                  status === "correct" && "bg-green-600 text-white",
                )}
              >
                {key === "Backspace" ? (
                  <Delete className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : key === "Enter" ? (
                  <CornerDownLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  key
                )}
              </button>
            );
          })}
        </div>
      ))}
      {/* 키 색으로만 보이는 판정을 스크린리더에 설명으로 전한다. 키 이름은 글자 그대로 두어야 해서
          이름에 섞지 않고, 따로 읽히지 않게 숨긴 채 설명으로만 연결한다. */}
      <div hidden>
        {Object.entries(usedKeys).map(([key, status]) => (
          <span key={key} id={`${descriptionId}-${key}`}>
            {resolveWordleTileLabel(key, status, t)}
          </span>
        ))}
      </div>
    </div>
  );
}
