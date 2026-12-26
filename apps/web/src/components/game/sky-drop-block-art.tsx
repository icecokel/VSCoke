import type { ReactNode } from "react";
import { GameConstants } from "./game-constants";
import styles from "./sky-drop.module.css";

type Tone = (typeof GameConstants.BLOCK_PALETTE)[number];
export type SkyDropExpression = "idle" | "surprised" | "happy" | "dizzy";

const ink = "var(--block-ink)";
const stroke = {
  fill: "none",
  stroke: ink,
  strokeWidth: 2.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const Eye = ({ x, y = 11, r = 4 }: { x: number; y?: number; r?: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill={ink} />
    <circle cx={x + r * 0.32} cy={y - r * 0.36} r={r * 0.34} fill="var(--block-shine)" />
  </>
);

// 눈과 입을 나눠 그려야 눈길과 하품을 따로 움직일 수 있다.
const idleFaces: Record<Tone, { eyes: ReactNode; mouth: ReactNode }> = {
  pink: {
    eyes: (
      <>
        <Eye x={16} r={4.4} />
        <path d="M36 12.5q4-5 8 0" {...stroke} />
      </>
    ),
    mouth: (
      <>
        <path d="M23 17.5h14q0 8.5-7 8.5t-7-8.5z" fill={ink} />
        <path d="M27 23q3.5-3 7 0-.8 3-3.5 3T27 23z" fill="var(--block-tongue)" />
      </>
    ),
  },
  orange: {
    eyes: <path d="M12 10.5q4 4 8 0M40 10.5q4 4 8 0" {...stroke} />,
    mouth: <ellipse cx="30" cy="20" rx="3.4" ry="4" fill={ink} />,
  },
  yellow: {
    eyes: <path d="M11.5 13q4.5-7 9 0M39.5 13q4.5-7 9 0" {...stroke} />,
    mouth: (
      <>
        <path d="M21 15.5h18q0 11-9 11t-9-11z" fill={ink} />
        <path d="M25 23.5q5-4.5 10 0-1.7 3-5 3t-5-3z" fill="var(--block-tongue)" />
      </>
    ),
  },
  green: {
    eyes: (
      <>
        <Eye x={19} y={13} r={3.2} />
        <Eye x={41} y={13} r={3.2} />
      </>
    ),
    mouth: <path d="M26 20.5q2-2 4 0t4 0" {...stroke} strokeWidth={2.2} />,
  },
  sky: {
    eyes: (
      <>
        <Eye x={17} y={11} r={5.4} />
        <Eye x={43} y={11.5} r={4} />
        <path d="M38.5 4.5q4-2.5 8 0" {...stroke} strokeWidth={2.2} />
      </>
    ),
    mouth: <circle cx="30" cy="20.5" r="2.9" fill={ink} />,
  },
  purple: {
    eyes: (
      <>
        <path d="M11 9.5h11q0 6.5-5.5 6.5T11 9.5zM38 9.5h11q0 6.5-5.5 6.5T38 9.5z" fill={ink} />
        <path d="M10 9.5h13M37 9.5h13" {...stroke} strokeWidth={2.4} />
      </>
    ),
    mouth: <path d="M26 21.5q6 1.5 10-3" {...stroke} />,
  },
  white: {
    eyes: <path d="M12.5 11.5q3.8 3.6 7.6 0M40 11.5q3.8 3.6 7.6 0" {...stroke} />,
    mouth: <path d="M25 18.5q5 5 10 0" {...stroke} />,
  },
  red: {
    eyes: (
      <>
        <Eye x={17.5} y={13} r={3.8} />
        <Eye x={42.5} y={13} r={3.8} />
        <path d="M11 5.5l10.5 4M49 5.5l-10.5 4" {...stroke} strokeWidth={3} />
      </>
    ),
    mouth: <path d="M24.5 23.5q5.5-5.5 11 0" {...stroke} />,
  },
};

const reactions: Record<
  Exclude<SkyDropExpression, "idle">,
  { eyes: ReactNode; mouth: ReactNode }
> = {
  surprised: {
    eyes: (
      <>
        <Eye x={16} y={10} r={5.4} />
        <Eye x={44} y={10} r={5.4} />
      </>
    ),
    mouth: <ellipse cx="30" cy="21" rx="4" ry="5" fill={ink} />,
  },
  happy: idleFaces.yellow,
  dizzy: {
    eyes: <path d="M12.5 7l7 8M19.5 7l-7 8M40.5 7l7 8M47.5 7l-7 8" {...stroke} strokeWidth={2.8} />,
    mouth: <path d="M23 21q3.5-4 7 0t7 0" {...stroke} />,
  },
};

// 색만으로 구분하지 않도록 색마다 다른 날씨 문양을 새긴다.
const emblems: Record<Tone, ReactNode> = {
  pink: (
    <path d="M10 17S2.5 12.5 2.5 7.4A3.9 3.9 0 0 1 10 5.7a3.9 3.9 0 0 1 7.5 1.7C17.5 12.5 10 17 10 17z" />
  ),
  orange: (
    <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L10 14.8l-5.3 2.9 1.1-5.9L1.5 7.7l5.9-.8z" />
  ),
  yellow: (
    <>
      <circle cx="10" cy="10" r="4.2" />
      <path
        d="M10 1v2.4M10 16.6V19M1 10h2.4M16.6 10H19M3.6 3.6l1.7 1.7M14.7 14.7l1.7 1.7M16.4 3.6l-1.7 1.7M5.3 14.7l-1.7 1.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  ),
  green: <path d="M17.5 2.5C7 2 2 7 3.2 14.2L1.8 17.5l1.7.8 1.5-2.9C13.5 17 18.5 11.5 17.5 2.5z" />,
  sky: <path d="M10 1.5s6.3 6.6 6.3 11A6.3 6.3 0 0 1 3.7 12.5C3.7 8.1 10 1.5 10 1.5z" />,
  purple: <path d="M12.8 1.8a8.4 8.4 0 1 0 5.5 11.6A7.1 7.1 0 0 1 12.8 1.8z" />,
  white: <path d="M5.4 16a4 4 0 0 1-.5-8 5.2 5.2 0 0 1 9.9-1.1A4.6 4.6 0 0 1 14.6 16z" />,
  red: <path d="M11.8 1 3.5 11.4h5L7.4 19l9-11.2h-5.5z" />,
};

export const SkyDropEmblem = ({ color, className }: { color: number; className?: string }) => (
  <svg viewBox="0 0 20 20" className={className} fill="currentColor" aria-hidden="true">
    {emblems[GameConstants.BLOCK_PALETTE[color]]}
  </svg>
);

interface SkyDropTileProps {
  color: number;
  expression?: SkyDropExpression;
  className?: string;
}

/** 블록 한 개의 몸통·표정·문양. 크기는 감싸는 쪽이 정한다. */
export const SkyDropTile = ({ color, expression = "idle", className = "" }: SkyDropTileProps) => {
  const tone = GameConstants.BLOCK_PALETTE[color];
  const face = expression === "idle" ? idleFaces[tone] : reactions[expression];

  return (
    <span className={`${styles.tile} ${className}`} data-tone={tone}>
      <SkyDropEmblem color={color} className={styles.emblem} />
      <svg viewBox="0 0 60 29" className={styles.face} aria-hidden="true">
        <g fill="var(--block-cheek)">
          <ellipse cx="7.5" cy="18.5" rx="5" ry="3.2" />
          <ellipse cx="52.5" cy="18.5" rx="5" ry="3.2" />
        </g>
        <g className={styles.eyes}>{face.eyes}</g>
        <g className={styles.mouth}>{face.mouth}</g>
      </svg>
      <SkyDropEmblem color={color} className={styles.emblem} />
    </span>
  );
};
