import type { CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { Pause, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { findNextSkyDropMedal, findSkyDropMedal } from "@/utils/sky-drop-util";
import { GameConstants } from "./game-constants";
import { getSkyDropSpawnProgress, type SkyDropState } from "./sky-drop-engine";
import { SkyDropMedalBadge, SkyDropStageIcon, skyDropStageKeys } from "./sky-drop-icons";
import { SkyDropCloudEdge } from "./sky-drop-scene";
import styles from "./sky-drop.module.css";

interface SkyDropHudProps {
  state: SkyDropState;
  stage: number;
  isMuted: boolean;
  onToggleMuted: () => void;
  onPause: () => void;
}

const { TIME_MULTIPLIERS, TIME_THRESHOLDS, COMBO_WINDOW } = GameConstants.SCORE;

// 배율이 오르기 직전에 다음 배율을 미리 알린다.
const stageNoticeMs = 5000;

// 막대가 무엇을 재는지 알 수 있게, 두 번째 줄이 내려올 때까지 이름을 붙인다.
const gaugeLabelMs = GameConstants.INITIAL_SPAWN_INTERVAL * 2;

export const SkyDropHud = ({ state, stage, isMuted, onToggleMuted, onPause }: SkyDropHudProps) => {
  const game = useTranslations("Game");
  const t = useTranslations("Game.skyDrop");
  const isPaused = state.status === "paused";
  const seconds = Math.floor(state.elapsedMs / 1000);
  const clock = `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  const untilNextStage = (TIME_THRESHOLDS[stage + 1] ?? Infinity) - state.elapsedMs;
  const isStageSoon = untilNextStage <= stageNoticeMs;
  const nextMedal = findNextSkyDropMedal(state.score);
  const medalFloor = findSkyDropMedal(state.score)?.score ?? 0;
  const spawnProgress = getSkyDropSpawnProgress(state);
  const comboLeft =
    state.lastMatchAt === null
      ? 0
      : Math.max(0, 1 - (state.elapsedMs - state.lastMatchAt) / COMBO_WINDOW);

  return (
    <>
      <SkyDropCloudEdge className={styles.ceiling} />
      <header inert={isPaused} className={styles.hud}>
        <div className={styles.scoreCard}>
          <p aria-hidden="true">{t("score")}</p>
          <output data-testid="sky-drop-score" aria-label={game("score")}>
            {state.score.toLocaleString()}
          </output>
        </div>
        <div className={styles.stageCard}>
          <SkyDropStageIcon stage={stage} />
          <p className={styles.stageName}>
            {t(`stages.${skyDropStageKeys[stage]}`)}
            <strong data-soon={isStageSoon}>
              {t(isStageSoon ? "multiplierSoon" : "multiplier", {
                value: TIME_MULTIPLIERS[isStageSoon ? stage + 1 : stage].toFixed(1),
              })}
            </strong>
          </p>
          <p className={styles.clock}>
            <span className="sr-only">{game("time")}</span>
            <span data-testid="sky-drop-time">{clock}</span>
          </p>
          <ol className={styles.stageTrack} aria-hidden="true">
            {skyDropStageKeys.map((key, index) => (
              <li key={key} data-state={index === stage ? "now" : index < stage ? "past" : "next"}>
                <SkyDropStageIcon stage={index} />
                <span>×{TIME_MULTIPLIERS[index].toFixed(1)}</span>
                <small>{t("seconds", { count: TIME_THRESHOLDS[index] / 1000 })}</small>
              </li>
            ))}
          </ol>
        </div>
        <p className={styles.combo} data-active={state.combo >= 2}>
          <span data-testid="sky-drop-combo">
            {state.combo >= 2 ? t("combo", { count: state.combo }) : ""}
          </span>
          <i style={{ scale: `${comboLeft.toFixed(3)} 1` }} aria-hidden="true" />
        </p>
        <div
          className={styles.spawnGauge}
          data-testid="sky-drop-spawn-gauge"
          data-soon={spawnProgress > 0.75}
          aria-hidden="true"
        >
          <svg viewBox="0 0 18 14" fill="currentColor">
            <rect width="5" height="4" rx="1.5" />
            <rect x="6.5" width="5" height="4" rx="1.5" />
            <rect x="13" width="5" height="4" rx="1.5" />
            <path d="M5 7.5h8l-4 5z" />
          </svg>
          {state.elapsedMs < gaugeLabelMs && <b>{t("nextRow")}</b>}
          <div>
            <span style={{ scale: `${spawnProgress.toFixed(3)} 1` }} />
          </div>
        </div>
        <div className={styles.hudButtons}>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={styles.roundButton}
            onClick={onToggleMuted}
            aria-label={isMuted ? t("unmute") : t("mute")}
            aria-pressed={isMuted}
          >
            {isMuted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className={styles.roundButton}
            onClick={onPause}
            aria-label={t("pause")}
            disabled={isPaused}
          >
            <Pause aria-hidden="true" />
          </Button>
        </div>
        <div className={styles.medalCard}>
          <SkyDropMedalBadge medal={nextMedal?.key ?? "star"} />
          <p>
            {nextMedal ? t("nextMedal", { medal: t(`medals.${nextMedal.key}`) }) : t("allMedals")}
            {nextMedal && (
              <strong>{t("pointsLeft", { points: nextMedal.score - state.score })}</strong>
            )}
          </p>
          <div className={styles.meter} aria-hidden="true">
            <span
              style={
                {
                  scale: `${nextMedal ? (state.score - medalFloor) / (nextMedal.score - medalFloor) : 1} 1`,
                } as CSSProperties
              }
            />
          </div>
        </div>
        <dl className={styles.keyCard}>
          <div>
            <dt>
              <kbd>Q</kbd>
              <kbd>W</kbd>
              <kbd>E</kbd>
            </dt>
            <dd>{t("keyMove")}</dd>
          </div>
          <div>
            <dt>
              <kbd>Esc</kbd>
            </dt>
            <dd>{t("keyPause")}</dd>
          </div>
        </dl>
      </header>
    </>
  );
};
