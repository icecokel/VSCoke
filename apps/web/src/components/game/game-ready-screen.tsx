"use client";

import { useCustomRouter } from "@/hooks/use-custom-router";
import { useTranslations } from "next-intl";
import { ArrowLeft, Play, RefreshCw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GameConstants } from "./game-constants";
import { useGameRanking } from "@/hooks/use-game-ranking";
import { SkyDropBlockFace } from "./sky-drop-block-face";
import styles from "./sky-drop.module.css";

interface GameReadyScreenProps {
  onStart: () => void;
  isReady: boolean;
}

export const GameReadyScreen = ({ onStart, isReady }: GameReadyScreenProps) => {
  const t = useTranslations("Game");
  const router = useCustomRouter();
  const { rankings, status, reload } = useGameRanking("SKY_DROP");
  const topRanking = rankings.slice(0, 3);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="sky-drop-ready">
      <div className={`${styles.readyBody} my-auto flex w-full flex-col items-center gap-5 py-5`}>
        <header className={`${styles.readyHeader} text-center`}>
          <p
            className={`${styles.readyTagline} mb-2 text-[10px] font-semibold tracking-[0.25em] text-muted-foreground`}
          >
            {t("skyDrop.tagline")}
          </p>
          <h1
            className={`${styles.readyTitle} text-4xl font-extrabold tracking-tight text-teal-400`}
          >
            {t("skyDrop.title")}
          </h1>
          <p
            className={`${styles.readyRules} mt-3 max-w-xs text-sm leading-6 text-muted-foreground`}
          >
            {t("skyDrop.rules")}
          </p>
        </header>
        <div
          className={`${styles.readyPreview} grid w-full max-w-52 grid-cols-3 gap-2 rounded-xl border border-border bg-muted/30 p-4`}
          aria-hidden="true"
        >
          {[0, 3, 2, 5, 6, 7, 1, 4, 3].map((color, index) => (
            <span
              key={index}
              className={`${styles.tile} ${styles.readyTile} h-6`}
              style={{ backgroundColor: GameConstants.BLOCK_PALETTE[color] }}
            >
              <SkyDropBlockFace color={color} />
            </span>
          ))}
        </div>
        <p className={`${styles.readyHint} text-center text-xs text-muted-foreground`}>
          {t("skyDrop.keyboardHint")}
        </p>
        <section
          className={`${styles.readyRanking} w-full max-w-xs rounded-xl border border-border bg-card p-4`}
          aria-labelledby="sky-drop-ranking"
        >
          <h2
            id="sky-drop-ranking"
            className={`${styles.readyRankingTitle} mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground`}
          >
            <Trophy className="size-4 text-yellow-500" aria-hidden="true" />
            {t("leaderboardTitle")}
          </h2>
          {status === "loading" ? (
            <p className="text-sm text-muted-foreground">{t("leaderboardLoading")}</p>
          ) : status === "error" ? (
            <div
              role="status"
              className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground"
            >
              <p>{t("apiUnavailable")}</p>
              <Button type="button" variant="ghost" className="min-h-11" onClick={reload}>
                <RefreshCw aria-hidden="true" />
                {t("arcadeBasketball.retry")}
              </Button>
            </div>
          ) : topRanking.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("leaderboardEmpty")}</p>
          ) : (
            <ol className={`${styles.readyRankingList} flex flex-col gap-2`}>
              {topRanking.map(entry => (
                <li
                  key={`${entry.rank}-${entry.createdAt}`}
                  className="flex items-center gap-3 text-sm"
                >
                  <span className="w-5 font-mono text-muted-foreground">{entry.rank}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {entry.user.displayName.trim() || t("unknownPlayer")}
                  </span>
                  <span className="font-semibold text-yellow-500 tabular-nums">
                    {entry.score.toLocaleString()}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className={`${styles.readyActions} flex w-full max-w-xs flex-col gap-2`}>
          <Button
            type="button"
            onClick={onStart}
            disabled={!isReady}
            size="lg"
            data-testid="game-start-button"
            className={`${styles.readyStartButton} min-h-12 rounded-xl bg-teal-400 text-base font-semibold text-gray-900 hover:bg-teal-500`}
          >
            <Play aria-hidden="true" />
            {t("start")}
          </Button>
          <Button
            type="button"
            onClick={() => router.push("/game")}
            variant="ghost"
            data-testid="game-exit-button"
            className={`${styles.readyExitButton} min-h-11 text-muted-foreground`}
          >
            <ArrowLeft aria-hidden="true" />
            {t("exit")}
          </Button>
        </div>
      </div>
    </div>
  );
};
