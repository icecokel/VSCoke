"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useCustomRouter } from "@/hooks/use-custom-router";
import { useGameShare } from "@/hooks/use-game-share";
import { useSession, signIn } from "next-auth/react";
import { Share2, RotateCcw, ArrowLeft, Save, Loader2, LogIn } from "lucide-react";
import { findNextSkyDropMedal, findSkyDropMedal } from "@/utils/sky-drop-util";
import { SkyDropTile } from "./sky-drop-block-art";
import { GameConstants } from "./game-constants";
import { getSkyDropStage } from "./sky-drop-engine";
import { SkyDropMedalBadge, skyDropLaneKeys, skyDropStageKeys } from "./sky-drop-icons";
import { SkyDropCloudEdge } from "./sky-drop-scene";
import { clearSkyDropPendingScore, parsePendingSkyDropScore } from "./sky-drop-storage";
import { submitScore } from "@/services/score-service";
import { toast } from "sonner";
import { getSessionApiIdToken, isAuthSessionError, type ApiTokenSession } from "@/lib/auth-token";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import styles from "./sky-drop.module.css";

// 자랑하기로 시작한 로그인을 취소하면 예약이 남아, 나중에 기록만 해도 공유가 저절로 실행된다.
const clearPendingShare = () => {
  try {
    localStorage.removeItem("pendingShare");
  } catch {
    /* 저장소 접근 제한 */
  }
};

interface ResultScreenProps {
  score: number;
  gameName: string;
  playTime: number;
  survivedMs: number;
  /** 판을 끝낸 열. 로그인 뒤 복원한 결과처럼 알 수 없으면 -1이다. */
  overflowColumns: number[];
  onRestart: () => void;
}

interface PendingScore {
  gameName: string;
  score: number;
  timestamp: number;
  playTime: number;
  requiresManualLogin?: boolean;
}

export const ResultScreen = ({
  score,
  gameName,
  playTime,
  survivedMs,
  overflowColumns,
  onRestart,
}: ResultScreenProps) => {
  const t = useTranslations("Game");
  const router = useCustomRouter();
  const { data: session, status } = useSession();
  const { share } = useGameShare();
  const [isSharing, setIsSharing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [resultId, setResultId] = useState<string | undefined>(undefined);
  const [rank, setRank] = useState<number | null>(null);
  const [weeklyRank, setWeeklyRank] = useState<number | null>(null);
  const [bestScore, setBestScore] = useState<number | null>(null);
  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [isPendingChecked, setIsPendingChecked] = useState(false);
  const hasAutoSubmitted = useRef(false);
  const isSubmittingRef = useRef(false);
  const isLoginRedirectingRef = useRef(false);
  const readPendingScore = useCallback((): PendingScore | null => {
    try {
      const pendingStr = localStorage.getItem("pendingScore");
      if (!pendingStr) return null;
      const pending = parsePendingSkyDropScore(pendingStr, Date.now());
      if (!pending || pending.gameName !== gameName || pending.score !== score) return null;
      return pending;
    } catch {
      return null;
    }
  }, [gameName, score]);
  const savePendingScore = useCallback(
    (requiresManualLogin: boolean = false) => {
      try {
        localStorage.setItem(
          "pendingScore",
          JSON.stringify({
            gameName,
            score,
            playTime,
            timestamp: Date.now(),
            requiresManualLogin,
          } satisfies PendingScore),
        );
      } catch {
        // 저장소 제한 환경에서도 현재 화면의 제출은 계속 허용한다.
      }
    },
    [gameName, score, playTime],
  );
  const apiTokenSession = session as ApiTokenSession | null;
  const sessionError = apiTokenSession?.error;
  const submitToken = getSessionApiIdToken(apiTokenSession);
  const isSessionLoading = status === "loading" || !isPendingChecked;
  const isAuthenticated = status === "authenticated";
  const requiresLoginForSubmit =
    !session || !isAuthenticated || !submitToken || isAuthSessionError(sessionError) || needsReauth;

  // 점수 제출 중에는 "기록 중" 표시를 건드리면 안 되므로 로그인 이동이 걸어 둔 표시만 푼다.
  const cancelLoginRedirect = useCallback(() => {
    if (!isLoginRedirectingRef.current) return;
    isLoginRedirectingRef.current = false;
    isSubmittingRef.current = false;
    setIsSubmitting(false);
    clearPendingShare();
  }, []);

  // 로그인하지 않은 채 돌아왔다면 공유 예약도 끝난 것이다.
  useEffect(() => {
    if (status === "unauthenticated") clearPendingShare();
  }, [status]);

  const startLoginForSubmit = useCallback(() => {
    savePendingScore(false);
    hasAutoSubmitted.current = false;
    isLoginRedirectingRef.current = true;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    signIn("google").catch(() => {
      cancelLoginRedirect();
      toast.error(t("apiUnavailable"), { id: "api-unavailable" });
    });
  }, [savePendingScore, cancelLoginRedirect, t]);

  // 로그인 화면에서 뒤로 오면 브라우저가 떠나기 직전 화면을 그대로 되살려(bfcache) 표시가 남는다.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) cancelLoginRedirect();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [cancelLoginRedirect]);

  // 점수 제출
  const handleSubmitScore = useCallback(
    async (token?: string) => {
      // 이미 제출되었거나, 제출 중이면 중단
      if (isSubmitted || isSubmitting || isSubmittingRef.current) return;

      isSubmittingRef.current = true;
      setIsSubmitting(true);
      try {
        const result = await submitScore({ gameName, score, playTime }, token);
        if (result.success && result.data) {
          setIsSubmitted(true);
          setResultId(result.data.id);
          setRank(result.data.rank ?? null);
          setWeeklyRank(result.data.weeklyRank ?? null);
          setBestScore(result.data.bestScore ?? null);
          setNeedsReauth(false);
          toast.success(t("submitSuccess"));
        } else if (result.requiresAuth) {
          savePendingScore(true);
          setNeedsReauth(true);
          toast.error(t("submitFail"));
        } else if (result.unavailable) {
          toast.error(t("apiUnavailable"), { id: "api-unavailable" });
        } else {
          toast.error(t("submitFail"));
        }
      } catch {
        toast.error(t("submitFail"));
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [gameName, score, playTime, isSubmitting, isSubmitted, savePendingScore, t],
  );

  const handleScoreAction = useCallback(() => {
    // 중복 실행 방지
    if (isSubmittingRef.current || isSessionLoading) return;
    if (requiresLoginForSubmit) {
      startLoginForSubmit();
      return;
    }
    handleSubmitScore(submitToken);
  }, [
    isSessionLoading,
    requiresLoginForSubmit,
    startLoginForSubmit,
    handleSubmitScore,
    submitToken,
  ]);

  // 이전 자동 제출 실패(401) 상태 복원
  useEffect(() => {
    const pending = readPendingScore();
    setIsPendingChecked(true);
    if (pending?.requiresManualLogin) {
      setNeedsReauth(true);
      return;
    }
    setNeedsReauth(false);
  }, [readPendingScore]);

  // 자동 제출: 정상 로그인 상태에서만 1회 시도
  useEffect(() => {
    if (score <= 0 || isSubmitted || isSubmitting || hasAutoSubmitted.current) return;
    if (requiresLoginForSubmit || isSessionLoading) return;
    hasAutoSubmitted.current = true;
    handleSubmitScore(submitToken);
  }, [
    score,
    isSubmitted,
    isSubmitting,
    requiresLoginForSubmit,
    isSessionLoading,
    handleSubmitScore,
    submitToken,
  ]);

  // 제출 성공 시 스토리지 정리
  useEffect(() => {
    if (isSubmitted) {
      try {
        localStorage.removeItem("pendingScore");
      } catch {
        /* 저장소 접근 제한 */
      }
    }
  }, [isSubmitted]);

  // 공유하기 (Web Share API)
  const handleShare = useCallback(async () => {
    if (isSharing) return;

    // 1. 점수 ID가 있으면 바로 공유
    if (resultId) {
      setIsSharing(true);
      try {
        await share({ score, gameName, id: resultId });
      } finally {
        setIsSharing(false);
      }
      return;
    }

    // 2. 로그인되어 있지 않거나, 제출이 안 된 경우 모달 띄우기
    if (!session || !isSubmitted) {
      setShowLoginDialog(true);
      return;
    }
  }, [score, gameName, share, isSharing, resultId, session, isSubmitted]);

  // 자동 공유 처리 (로그인/제출 후 복귀 시)
  useEffect(() => {
    try {
      if (resultId && localStorage.getItem("pendingShare") === "true") {
        localStorage.removeItem("pendingShare");
        // 브라우저 정책상 자동 share가 막힐 수 있으므로 try-catch
        share({ score, gameName, id: resultId }).catch(() => {
          // 실패하면 토스트나 알림 등으로 유도 (이미 share 내부에서 처리됨/fallback)
        });
      }
    } catch {
      /* 저장소 접근 제한 시 수동 공유만 제공한다. */
    }
  }, [resultId, share, score, gameName]);

  const handleConfirmLogin = () => {
    setShowLoginDialog(false);
    try {
      localStorage.setItem("pendingShare", "true");
    } catch {
      /* 저장소 접근 제한 */
    }
    handleScoreAction();
  };

  // 판이 끝나면 조작하던 화면이 사라진다. 결과 제목으로 포커스를 옮겨 낭독기가 종료와 점수를 읽게 한다.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), []);

  const [firstLane = "", secondLane = ""] = overflowColumns.map(column =>
    t(`skyDrop.lanes.${skyDropLaneKeys[column]}`),
  );
  const medal = findSkyDropMedal(score);
  const nextMedal = findNextSkyDropMedal(score);
  const medalFloor = medal?.score ?? 0;
  // 첫 메달이 아직 먼 판에서는 더 가까운 목표인 다음 하늘까지 남은 시간을 보여 준다.
  const nextStage = getSkyDropStage(survivedMs) + 1;
  const stageGoal = medal ? undefined : GameConstants.SCORE.TIME_THRESHOLDS[nextStage];
  const goal = stageGoal
    ? {
        label: t("skyDrop.survived", { seconds: Math.floor(survivedMs / 1000) }),
        left: t("skyDrop.untilStage", {
          stage: t(`skyDrop.stages.${skyDropStageKeys[nextStage]}`),
          seconds: Math.ceil((stageGoal - survivedMs) / 1000),
        }),
        progress: survivedMs / stageGoal,
      }
    : nextMedal
      ? {
          label: t("skyDrop.nextMedal", { medal: t(`skyDrop.medals.${nextMedal.key}`) }),
          left: t("skyDrop.pointsLeft", { points: nextMedal.score - score }),
          progress: (score - medalFloor) / (nextMedal.score - medalFloor),
        }
      : { label: t("skyDrop.allMedals"), left: null, progress: 1 };

  return (
    <div className={styles.result} data-testid="sky-drop-result">
      <SkyDropCloudEdge className={styles.ceiling} />
      <Button
        type="button"
        onClick={() => {
          clearSkyDropPendingScore();
          router.push("/game");
        }}
        variant="ghost"
        className={styles.resultBack}
      >
        <ArrowLeft aria-hidden="true" />
        {t("goToDashboard")}
      </Button>
      <div className={styles.resultCard}>
        <div className={styles.fallen} aria-hidden="true">
          {[7, 2, 4].map(color => (
            <SkyDropTile key={color} color={color} expression={medal ? "happy" : "dizzy"} />
          ))}
        </div>
        <div>
          <h2
            ref={headingRef}
            tabIndex={-1}
            aria-describedby="sky-drop-score-label sky-drop-final-score"
          >
            {t("gameOver")}
          </h2>
          {overflowColumns.length > 0 && (
            <p className={styles.overReason}>
              {t("skyDrop.overReason", {
                count: overflowColumns.length,
                first: firstLane,
                second: secondLane,
              })}
            </p>
          )}
          <div className={styles.finalScore}>
            {medal && <SkyDropMedalBadge medal={medal.key} />}
            <div>
              <p id="sky-drop-score-label">
                {medal
                  ? t("skyDrop.finalScoreMedal", { medal: t(`skyDrop.medals.${medal.key}`) })
                  : t("skyDrop.finalScore")}
              </p>
              <p id="sky-drop-final-score" data-testid="sky-drop-final-score">
                {score.toLocaleString()}
              </p>
            </div>
          </div>
          {/* 아래 막대가 생존 시간을 말하지 않는 판에서만 따로 적는다. */}
          {!stageGoal && (
            <p className={styles.survival}>
              {t("skyDrop.survived", { seconds: Math.floor(survivedMs / 1000) })} ·{" "}
              {t(`skyDrop.stages.${skyDropStageKeys[getSkyDropStage(survivedMs)]}`)}
            </p>
          )}
          <div className={styles.goal}>
            <p>
              {goal.label}
              {goal.left && <strong>{goal.left}</strong>}
            </p>
            <div className={styles.meter} aria-hidden="true">
              <span style={{ scale: `${goal.progress} 1` }} />
            </div>
          </div>
          {isSubmitted ? (
            <dl className={styles.records}>
              <div>
                <dt>{t("currentRank")}</dt>
                <dd>{rank ? `#${rank}` : "—"}</dd>
              </div>
              <div>
                <dt>{t("weeklyRank")}</dt>
                <dd>{weeklyRank ? `#${weeklyRank}` : "—"}</dd>
              </div>
              <div>
                <dt>{t("bestScore")}</dt>
                <dd>{bestScore?.toLocaleString() ?? "—"}</dd>
              </div>
            </dl>
          ) : (
            score > 0 && <p className={styles.rankPrompt}>{t("skyDrop.rankPrompt")}</p>
          )}
          {isSubmitted && bestScore !== null && score >= bestScore && (
            <p className={styles.newRecord}>{t("skyDrop.personalBest")}</p>
          )}
        </div>
        <div className={styles.resultActions}>
          <Button
            type="button"
            onClick={onRestart}
            disabled={isSubmitting || isSharing}
            className={styles.primaryButton}
            data-testid="sky-drop-restart"
          >
            <RotateCcw aria-hidden="true" />
            {t("restart")}
          </Button>
          {score > 0 && (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={handleScoreAction}
                disabled={isSubmitting || isSubmitted || isSharing || isSessionLoading}
                className={styles.secondaryButton}
                data-testid="sky-drop-submit"
              >
                {isSubmitting ? (
                  <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />
                ) : requiresLoginForSubmit ? (
                  <LogIn aria-hidden="true" />
                ) : (
                  <Save aria-hidden="true" />
                )}
                {isSubmitting
                  ? t("submitting")
                  : isSubmitted
                    ? t("submitted")
                    : requiresLoginForSubmit
                      ? t("loginAndSubmit")
                      : t("submitScore")}
              </Button>
              <Button
                type="button"
                onClick={handleShare}
                disabled={isSharing || isSubmitting}
                variant="ghost"
                className={styles.secondaryButton}
                data-testid="sky-drop-share"
              >
                {isSharing ? (
                  <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Share2 aria-hidden="true" />
                )}
                {t("share")}
              </Button>
            </>
          )}
        </div>
      </div>
      <AlertDialog open={showLoginDialog} onOpenChange={setShowLoginDialog}>
        <AlertDialogContent className="z-[105]">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("skyDrop.loginTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("skyDrop.loginDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("skyDrop.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmLogin}>
              {t("loginAndSubmit")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {isSubmitting && (
        <div className={styles.submitting} role="status" aria-live="polite">
          <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />
          {t("submitting")}
        </div>
      )}
    </div>
  );
};
