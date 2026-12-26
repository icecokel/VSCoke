import type { SkyDropMedal } from "@/utils/sky-drop-util";
import styles from "./sky-drop.module.css";

export const skyDropLaneKeys = ["left", "middle", "right"] as const;
export const skyDropStageKeys = ["evening", "night", "starry", "aurora"] as const;

export const SkyDropStageIcon = ({ stage }: { stage: number }) => (
  <svg viewBox="0 0 24 24" className={styles.stageIcon} aria-hidden="true">
    {stage === 0 && (
      <>
        <path d="M5 15a7 7 0 0 1 14 0z" fill="var(--dusk)" />
        <path
          d="M2 18.5h20M6 22h12M12 3v2.5M4.5 6.5 6 8.2M19.5 6.5 18 8.2"
          stroke="var(--dusk)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </>
    )}
    {stage === 1 && (
      <path d="M15.5 3a9.5 9.5 0 1 0 6 12.5A8.2 8.2 0 0 1 15.5 3z" fill="var(--moon)" />
    )}
    {stage === 2 && (
      <>
        <path d="m10 3 2.3 5.6L18 11l-5.7 2.4L10 19l-2.3-5.6L2 11l5.7-2.4z" fill="var(--star)" />
        <path
          d="m18.5 14 1.1 2.4 2.4 1.1-2.4 1.1-1.1 2.4-1.1-2.4-2.4-1.1 2.4-1.1z"
          fill="var(--star)"
        />
      </>
    )}
    {stage === 3 && (
      <path
        d="M2 9.5c4-7 7 2 11-2.5S20 3.5 22 5M2 15.5c4-7 7 2 11-2.5s7-3.5 9-2M5 21c3.5-4.5 6 .5 9-2.5s4-2 6-1"
        stroke="var(--aurora)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    )}
  </svg>
);

/** 메달 그림. 등급은 리본·테두리 색과 가운데 문양으로 구분한다. */
export const SkyDropMedalBadge = ({
  medal,
  className = "",
}: {
  medal: SkyDropMedal["key"];
  className?: string;
}) => (
  <svg
    viewBox="0 0 64 72"
    className={`${styles.medal} ${className}`}
    data-medal={medal}
    aria-hidden="true"
  >
    <path d="M18 38 10 68l12-5 7 8 6-26zM46 38l8 30-12-5-7 8-6-26z" fill="var(--ribbon)" />
    <circle cx="32" cy="28" r="26" fill="var(--medal-dark)" />
    <circle cx="32" cy="26" r="26" fill="var(--medal)" />
    <circle cx="32" cy="26" r="19.5" fill="none" stroke="var(--medal-light)" strokeWidth="3" />
    <g fill="var(--medal-light)">
      {medal === "diamond" ? (
        <path d="M22 20h20l5 6-15 15-15-15z" />
      ) : medal === "trophy" ? (
        <path d="M23 15h18v3h5c0 7-3 10-7 10.5-1.2 2.5-3 4-5 4.5v3h5v3H25v-3h5v-3c-2-.5-3.8-2-5-4.5-4-.5-7-3.5-7-10.5h5z" />
      ) : medal === "crown" ? (
        <path d="m18 18 7 6 7-10 7 10 7-6-3 18H21z" />
      ) : (
        <path d="m32 13 4 8.6 9.4 1.2-6.9 6.5 1.7 9.3L32 34l-8.2 4.6 1.7-9.3-6.9-6.5 9.4-1.2z" />
      )}
    </g>
  </svg>
);
