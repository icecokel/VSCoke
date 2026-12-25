"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useGameShare } from "@/hooks/use-game-share";
import type { RoundStats } from "./arcade-basketball-engine";
import styles from "./arcade-basketball.module.css";
import { BasketballScoreSubmit } from "./basketball-score-submit";

interface ResultProps {
  score: number;
  previousBest: number;
  stats: RoundStats | null;
  onRestart: () => void;
  onExit: () => void;
}

const resultTitleId = "arcade-basketball-result-title";

export const BasketballResult = ({
  score,
  previousBest,
  stats,
  onRestart,
  onExit,
}: ResultProps) => {
  const t = useTranslations("Game.arcadeBasketball");
  const game = useTranslations("Game");
  const { share } = useGameShare();
  const [resultId, setResultId] = useState<string>();
  const [isSharing, setIsSharing] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const isNewRecord = score > previousBest;

  useEffect(() => {
    // 슛 키(Space·Enter)는 버튼 실행 키이기도 하다. 버튼에 포커스를 주면 종료 순간의 슛 입력이
    // 새 판을 시작해 방금 점수를 지우므로 결과 영역 자체로 옮긴다.
    resultRef.current?.focus({ preventScroll: true });
  }, []);

  const onShare = async () => {
    setIsSharing(true);
    try {
      // 점수를 등록했으면 결과 페이지를, 아니면 게임 페이지를 공유한다.
      await share({ score, gameName: "arcade-basketball", id: resultId });
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <div
      ref={resultRef}
      tabIndex={-1}
      role="group"
      aria-labelledby={resultTitleId}
      className={styles.overlay}
      data-testid="basketball-result"
    >
      <h1 id={resultTitleId}>{t("finished")}</h1>
      <dl className={styles.result}>
        <div>
          <dt>{t("score")}</dt>
          <dd>{score}</dd>
        </div>
        <div data-new-record={isNewRecord}>
          <dt data-testid="basketball-best-label">{t(isNewRecord ? "newRecord" : "best")}</dt>
          <dd data-testid="basketball-best">{Math.max(score, previousBest)}</dd>
        </div>
      </dl>
      {stats && stats.attempts > 0 && (
        <dl className={styles.stats} data-testid="basketball-stats">
          <div>
            <dt>{t("accuracy")}</dt>
            <dd>{Math.round((stats.baskets / stats.attempts) * 100)}%</dd>
          </div>
          <div>
            <dt>{t("bestStreak")}</dt>
            <dd>{stats.bestStreak}</dd>
          </div>
          <div>
            <dt>{t("perfectShots")}</dt>
            <dd>{stats.perfectShots}</dd>
          </div>
        </dl>
      )}
      <BasketballScoreSubmit score={score} stats={stats} onSubmitted={setResultId} />
      <div className={styles.resultActions}>
        <Button type="button" className={styles.primary} onClick={onRestart}>
          {t("restart")}
        </Button>
        {score > 0 && (
          <Button
            type="button"
            variant="outline"
            className={styles.exit}
            disabled={isSharing}
            onClick={() => void onShare()}
          >
            <Share2 aria-hidden="true" />
            {t("share")}
          </Button>
        )}
      </div>
      <Button type="button" variant="ghost" className={styles.exit} onClick={onExit}>
        {game("exit")}
      </Button>
    </div>
  );
};
