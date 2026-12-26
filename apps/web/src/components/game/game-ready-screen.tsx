"use client";

import { useCustomRouter } from "@/hooks/use-custom-router";
import { useTranslations } from "next-intl";
import { ArrowLeft, Play, RefreshCw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGameRanking } from "@/hooks/use-game-ranking";
import { SkyDropTile } from "./sky-drop-block-art";
import { SkyDropCloudEdge } from "./sky-drop-scene";
import styles from "./sky-drop.module.css";

// 놀이 방법 세 장면. 세 열의 블록 색을 위에서부터 적고, 블록을 집은 열은 lifted로 표시한다.
const lessons = [
  {
    lanes: [
      [2, 5],
      [0, 4, 4],
      [5, 4],
    ],
    lifted: 2,
  },
  {
    lanes: [
      [2, 5],
      [0, 4, 4],
      [5, 4],
    ],
    lifted: 2,
  },
  { lanes: [[2, 5], [0, 4, 4, 4], [5]], lifted: null },
];

const SkyDropLesson = ({ step }: { step: number }) => {
  const { lanes, lifted } = lessons[step];
  return (
    <span className={styles.lesson} data-step={step}>
      {lanes.map((lane, index) => (
        <span key={index} data-lifted={lifted === index}>
          {lane.map((color, row) => (
            <SkyDropTile
              key={row}
              color={color}
              expression={step === 2 && color === 4 ? "happy" : "idle"}
            />
          ))}
          {step === 1 && index === 1 && <em />}
        </span>
      ))}
      {step === 1 && (
        <svg viewBox="0 0 26 24" className={styles.path}>
          <path d="M24 1C24 14 16 19 5 19" />
          <path d="M10 12l-7 7 8 5" />
        </svg>
      )}
      {step === 2 ? (
        <b>+100</b>
      ) : (
        <svg viewBox="0 0 24 24" className={styles.pointer}>
          {/* 끌기가 아니라 한 번씩 누르는 조작임을 손끝의 울림으로 보인다. */}
          <path d="M4.6 5.4a5.8 5.8 0 0 1 11.2 0" className={styles.tap} />
          <path d="M8 4a2.2 2.2 0 0 1 4.4 0v6l5 1.3a3.4 3.4 0 0 1 2.5 3.8l-.6 3.9a3.5 3.5 0 0 1-3.5 3h-4a4 4 0 0 1-3.2-1.6l-4-5.3a1.9 1.9 0 0 1 2.9-2.5L8 13z" />
        </svg>
      )}
    </span>
  );
};

interface GameReadyScreenProps {
  onStart: () => void;
  isReady: boolean;
}

export const GameReadyScreen = ({ onStart, isReady }: GameReadyScreenProps) => {
  const t = useTranslations("Game");
  const router = useCustomRouter();
  const { rankings, status, reload } = useGameRanking("SKY_DROP");
  const topRanking = rankings.slice(0, 3);
  const [firstWord, ...restWords] = t("skyDrop.title").split(" ");
  const logo = (
    <>
      {firstWord} <b>{restWords.join(" ")}</b>
    </>
  );

  return (
    <div className={styles.ready} data-testid="sky-drop-ready">
      <SkyDropCloudEdge className={styles.ceiling} />
      <div className={styles.readyBody}>
        <header className={styles.readyHeader}>
          <div className={styles.friends} aria-hidden="true">
            {[0, 3, 2, 4, 5].map(color => (
              <SkyDropTile key={color} color={color} />
            ))}
          </div>
          <h1 className={styles.logo}>
            <span className={styles.logoOutline} aria-hidden="true">
              {logo}
            </span>
            <span>{logo}</span>
          </h1>
          <p className={styles.tagline}>{t("skyDrop.tagline")}</p>
        </header>
        <section className={styles.howTo} aria-label={t("skyDrop.howTo.title")}>
          <ol aria-hidden="true">
            {(["pick", "place", "clear"] as const).map((step, index) => (
              <li key={step}>
                <SkyDropLesson step={index} />
                <span>{t(`skyDrop.howTo.${step}`)}</span>
              </li>
            ))}
          </ol>
          <p>{t("skyDrop.rules")}</p>
          <p className={styles.keyboardHint}>{t("skyDrop.keyboardHint")}</p>
        </section>
        <section className={styles.ranking} aria-labelledby="sky-drop-ranking">
          <h2 id="sky-drop-ranking">
            <Trophy aria-hidden="true" />
            {t("leaderboardTitle")}
          </h2>
          {status === "loading" ? (
            <p>{t("leaderboardLoading")}</p>
          ) : status === "error" ? (
            <div role="status" className={styles.rankingError}>
              <p>{t("apiUnavailable")}</p>
              <Button type="button" variant="ghost" className={styles.quietButton} onClick={reload}>
                <RefreshCw aria-hidden="true" />
                {t("arcadeBasketball.retry")}
              </Button>
            </div>
          ) : topRanking.length === 0 ? (
            <p>{t("leaderboardEmpty")}</p>
          ) : (
            <ol>
              {topRanking.map(entry => (
                <li key={`${entry.rank}-${entry.createdAt}`}>
                  <span className={styles.rank} data-rank={entry.rank}>
                    {entry.rank}
                  </span>
                  <span className={styles.player}>
                    {entry.user.displayName.trim() || t("unknownPlayer")}
                  </span>
                  <span className={styles.rankScore}>{entry.score.toLocaleString()}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className={styles.readyActions}>
          <Button
            type="button"
            onClick={onStart}
            disabled={!isReady}
            size="lg"
            data-testid="game-start-button"
            className={styles.primaryButton}
          >
            <Play aria-hidden="true" />
            {t("start")}
          </Button>
          <Button
            type="button"
            onClick={() => router.push("/game")}
            variant="ghost"
            data-testid="game-exit-button"
            className={styles.quietButton}
          >
            <ArrowLeft aria-hidden="true" />
            {t("exit")}
          </Button>
        </div>
      </div>
    </div>
  );
};
