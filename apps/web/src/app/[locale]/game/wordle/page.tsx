"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useWordle } from "@/hooks/use-wordle";
import { WordleBoard } from "@/components/wordle/wordle-board";
import { WordleKeyboard } from "@/components/wordle/wordle-keyboard";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ArrowLeft, RefreshCw, Loader2 } from "lucide-react";
import styles from "@/components/wordle/wordle.module.css";
import { ShareLinkButton } from "@/components/share/share-link-button";
import { useTranslations } from "next-intl";
import { isIgnoredWordleKey } from "@/lib/wordle/wordle-key-guard";
import { CustomLink } from "@/components/custom-link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const wordleResultToastId = "wordle-result";

export default function WordlePage() {
  const gameRef = useRef<HTMLElement>(null);
  const pressedControl = useRef<Element | null>(null);
  const tShare = useTranslations("Share");
  const tGame = useTranslations("Game");
  const {
    currentGuess,
    guesses,
    history,
    turn,
    gameStatus,
    usedKeys,
    handleKeyup,
    resetGame,
    answer,
    isLoading,
    isValidating,
    error,
  } = useWordle();
  const canInput = Boolean(answer) && gameStatus === "playing" && !isLoading && !isValidating;

  useEffect(() => {
    gameRef.current?.focus({ preventScroll: true });
  }, []);

  // 마우스·터치로 누른 버튼·링크에 남은 포커스는 게임 입력을 막지 않는다.
  // Tab으로 옮긴 포커스는 그 버튼·링크를 조작하려는 것으로 본다.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      pressedControl.current = e.target instanceof Element ? e.target.closest("button, a") : null;
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  // 윈도우 키보드 이벤트 리스너
  // useEffect로 바꿔 달면 판정이 화면에 나온 뒤에도 잠시 이전 리스너가 남아 글자를 버린다.
  useLayoutEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Tab") pressedControl.current = null;
      if (isIgnoredWordleKey(e)) return;
      const control =
        e.target instanceof HTMLElement
          ? e.target.closest("button, a, input, textarea, select, [contenteditable='true']")
          : null;
      if (control && control !== pressedControl.current) return;

      e.preventDefault();
      handleKeyup(e.key);
    };

    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [handleKeyup]);

  // 게임 종료 시 자동 알림
  useEffect(() => {
    if (gameStatus === "won") {
      toast.success(tGame("wordleWonTitle"), {
        id: wordleResultToastId,
        description: tGame("wordleWonDescription"),
      });
    } else if (gameStatus === "lost") {
      toast.error(tGame("wordleLostTitle"), {
        id: wordleResultToastId,
        description: tGame("wordleLostDescription", { answer }),
      });
    } else {
      toast.dismiss(wordleResultToastId);
    }
    return () => {
      toast.dismiss(wordleResultToastId);
    };
  }, [gameStatus, answer, tGame]);

  return (
    <main
      ref={gameRef}
      tabIndex={-1}
      className="flex h-full min-h-0 w-full min-w-0 items-center justify-center bg-background"
    >
      <div className={styles.frame} data-testid="wordle-frame">
        {/* Header */}
        <header
          className={`flex shrink-0 flex-wrap items-center justify-between gap-y-2 px-4 py-3 ${styles.header}`}
        >
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                  <CustomLink href="/game" aria-label={tGame("viewOtherGames")}>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </CustomLink>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tGame("viewOtherGames")}</TooltipContent>
            </Tooltip>
            <h1 className="text-xl font-bold tracking-tight" data-testid="wordle-title">
              {tGame("wordleTitle")}
            </h1>
          </div>
          <div className="flex items-center gap-1">
            <ShareLinkButton
              variant="ghost"
              size="icon"
              iconOnly
              text={tShare("wordleText", { gameName: tGame("wordleTitle") })}
              label={tShare("share")}
              className="max-md:h-8 max-md:w-8"
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={event => {
                event.currentTarget.blur();
                void resetGame();
              }}
              title={tGame("restart")}
              aria-label={tGame("restart")}
              data-testid="wordle-header-restart"
              className="h-8 w-8"
            >
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
          {gameStatus !== "playing" && (
            <div role="status" data-testid="wordle-result" className="w-full text-center text-sm">
              <p className="font-semibold">
                {tGame(gameStatus === "won" ? "wordleWonTitle" : "wordleLostTitle")}
              </p>
              <p className="text-xs text-muted-foreground">
                {gameStatus === "won"
                  ? tGame("wordleWonDescription")
                  : tGame("wordleLostDescription", { answer })}
              </p>
            </div>
          )}
        </header>

        {/* Board - flex-1로 남은 공간 채움 */}
        <div className={styles.boardArea}>
          {isLoading ? (
            <div className="flex flex-col items-center gap-4 text-muted-foreground">
              <Loader2 className="h-10 w-10 animate-spin" />
              <p data-testid="wordle-loading" aria-live="polite">
                {tGame("loading")}
              </p>
            </div>
          ) : !answer && error ? (
            <div
              data-testid="wordle-error"
              className="flex flex-col items-center gap-4 px-4 text-center text-sm text-gray-200"
            >
              <p>{tGame("apiUnavailable")}</p>
              <Button
                onClick={() => {
                  void resetGame();
                }}
              >
                {tGame("restart")}
              </Button>
            </div>
          ) : (
            <WordleBoard
              guesses={guesses}
              history={history}
              currentGuess={currentGuess}
              turn={turn}
            />
          )}
        </div>

        {/* Keyboard - 하단 고정 */}
        <footer className={`shrink-0 px-2 ${styles.footer}`}>
          <WordleKeyboard onKey={handleKeyup} usedKeys={usedKeys} disabled={!canInput} />
        </footer>
      </div>
    </main>
  );
}
