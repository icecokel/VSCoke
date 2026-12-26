import styles from "./sky-drop-scene.module.css";

type Roof = "gable" | "hip" | "flat" | "tower";

// 화면이 좁으면 양끝부터 잘리므로 눈에 띄는 집을 가운데에 모은다.
const houses: { x: number; w: number; h: number; roof: Roof; tone: 0 | 1 | 2 }[] = [
  { x: 0, w: 84, h: 62, roof: "gable", tone: 1 },
  { x: 78, w: 62, h: 88, roof: "flat", tone: 0 },
  { x: 134, w: 96, h: 58, roof: "hip", tone: 2 },
  { x: 224, w: 58, h: 96, roof: "gable", tone: 1 },
  { x: 276, w: 88, h: 66, roof: "gable", tone: 0 },
  { x: 358, w: 70, h: 84, roof: "hip", tone: 1 },
  { x: 422, w: 54, h: 60, roof: "gable", tone: 2 },
  { x: 470, w: 46, h: 104, roof: "tower", tone: 0 },
  { x: 510, w: 92, h: 70, roof: "hip", tone: 1 },
  { x: 596, w: 62, h: 92, roof: "gable", tone: 2 },
  { x: 652, w: 84, h: 62, roof: "gable", tone: 0 },
  { x: 730, w: 54, h: 86, roof: "flat", tone: 1 },
  { x: 778, w: 92, h: 60, roof: "hip", tone: 0 },
  { x: 864, w: 60, h: 98, roof: "gable", tone: 2 },
  { x: 918, w: 90, h: 66, roof: "gable", tone: 1 },
  { x: 1002, w: 50, h: 100, roof: "tower", tone: 0 },
  { x: 1046, w: 84, h: 64, roof: "hip", tone: 2 },
  { x: 1124, w: 78, h: 84, roof: "gable", tone: 1 },
];
const ground = 200;

const roofPath = ({ x, w, h, roof }: (typeof houses)[number]): string => {
  const top = ground - h;
  if (roof === "gable")
    return `M${x - 5} ${top + 4}L${x + w / 2} ${top - w * 0.42}L${x + w + 5} ${top + 4}z`;
  if (roof === "hip")
    return `M${x - 6} ${top + 4}L${x + w * 0.22} ${top - 24}H${x + w * 0.78}L${x + w + 6} ${top + 4}z`;
  if (roof === "tower")
    return `M${x - 6} ${top + 4}L${x + w / 2} ${top - 58}L${x + w + 6} ${top + 4}z`;
  return `M${x - 4} ${top - 5}h${w + 8}v9h${-(w + 8)}z`;
};

const Town = () => (
  <svg className={styles.town} viewBox="0 0 1200 200" preserveAspectRatio="xMidYMax slice">
    <path
      className={styles.hillFar}
      d="M0 200V70C120 20 210 30 320 58S520 96 640 52 860 14 960 46s160 34 240 6v148z"
    />
    <path
      className={styles.hillNear}
      d="M0 200v-74C110 84 200 92 330 116s220 14 340-12 210-26 320 2 140 20 210-2v96z"
    />
    {houses.map((house, index) => {
      const top = ground - house.h;
      const rows = house.h > 80 ? 2 : 1;
      const columns = house.w > 80 ? 3 : house.w > 50 ? 2 : 1;
      return (
        <g key={house.x} data-tone={house.tone}>
          {house.roof === "gable" && index % 3 !== 0 && (
            <rect
              className={styles.chimney}
              x={house.x + house.w * 0.7}
              y={top - 30}
              width="9"
              height="30"
              rx="2"
            />
          )}
          <rect className={styles.wall} x={house.x} y={top} width={house.w} height={house.h} />
          <path className={styles.roof} d={roofPath(house)} />
          <path
            className={styles.door}
            d={`M${house.x + house.w * 0.5 - 8} ${ground}v-17a8 8 0 0 1 16 0v17z`}
          />
          {Array.from({ length: rows * columns }, (_, slot) => (
            <rect
              key={slot}
              className={styles.window}
              data-lit={(index * 7 + slot * 5) % 4}
              x={house.x + (house.w / columns) * ((slot % columns) + 0.5) - 5.5}
              y={top + 13 + Math.floor(slot / columns) * 25}
              width="11"
              height="14"
              rx="3"
            />
          ))}
        </g>
      );
    })}
    {[118, 344, 500, 640, 852, 1090].map((x, index) => (
      <g key={x} className={styles.tree}>
        <circle cx={x} cy={ground - 24} r={index % 2 ? 17 : 21} />
        <circle cx={x + 16} cy={ground - 14} r="15" />
        <circle cx={x - 15} cy={ground - 13} r="14" />
      </g>
    ))}
  </svg>
);

const stars = Array.from({ length: 34 }, (_, index) => ({
  x: (index * 61.8 + 7) % 100,
  y: (index * 37.3 + 4) % 62,
  size: index % 7 === 0 ? 4 : index % 3 === 0 ? 3 : 2,
}));

/** 점수 배율이 오르는 시간대(저녁·밤·별밤·오로라)를 배경의 빛과 창문으로 보여 준다. */
export const SkyDropScene = () => (
  <div className={styles.scene} aria-hidden="true">
    <div className={`${styles.glow} ${styles.evening}`} />
    <div className={`${styles.glow} ${styles.night}`} />
    <div className={`${styles.glow} ${styles.starry}`} />
    <div className={`${styles.glow} ${styles.aurora}`} />
    <div className={styles.stars}>
      {stars.map(({ x, y, size }) => (
        <i key={x} style={{ left: `${x}%`, top: `${y}%`, width: size, height: size }} />
      ))}
    </div>
    <Town />
  </div>
);

// 크기가 고른 물결은 레이스처럼 보인다. 큰 뭉치 사이에 작은 뭉치를 섞는다.
const makePuffs = (radii: number[], start: number) =>
  Array.from({ length: 30 }).reduce<{ x: number; r: number }[]>((list, _, index) => {
    const r = radii[index % radii.length];
    const previous = list.at(-1);
    return [...list, { x: previous ? previous.x + (previous.r + r) * 0.72 : start, r }];
  }, []);
const frontPuffs = makePuffs([34, 22, 44, 28, 38, 20, 48, 26], -6);
const backPuffs = makePuffs([40, 30, 26, 46, 24, 36], 18);

/** 블록이 내려오는 구름 아랫면. */
export const SkyDropCloudEdge = ({ className = "" }: { className?: string }) => (
  <svg
    className={`${styles.cloudEdge} ${className}`}
    viewBox="0 0 1200 60"
    preserveAspectRatio="xMidYMax slice"
    aria-hidden="true"
  >
    <g className={styles.edgeShade}>
      <rect y="-60" width="1200" height="84" />
      {backPuffs.map(({ x, r }) => (
        <circle key={x} cx={x} cy={56 - r} r={r} />
      ))}
    </g>
    <g className={styles.edgeLight}>
      <rect y="-60" width="1200" height="78" />
      {frontPuffs.map(({ x, r }) => (
        <circle key={x} cx={x} cy={44 - r * 0.9} r={r} />
      ))}
    </g>
  </svg>
);
