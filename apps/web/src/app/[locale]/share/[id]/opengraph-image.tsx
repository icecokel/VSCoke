import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { getGameResult } from "@/services/score-service";
import { siteHost } from "@/lib/site-url";
import { gameCenterTitle, getShareGameTitle } from "@/lib/share-game-title";

export const alt = "Game Result";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// 숫자만 매번 그린다. 배경과 단위는 시안의 글꼴을 유지하고 외부 글꼴 서버에 의존하지 않는다.
const renderSkyDropScore = async (locale: string, score: number) => {
  const language = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const folder = path.join(process.cwd(), "src/assets/score", language.toLowerCase());
  const [background, unit] = await Promise.all([
    readFile(path.join(folder, "sky-drop.png")),
    readFile(path.join(folder, "unit.png")),
  ]);
  const digits = score.toLocaleString(language);
  const fontSize = Math.min(134, Math.floor(620 / digits.length));
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        backgroundImage: `url(data:image/png;base64,${background.toString("base64")})`,
        backgroundSize: "1200px 630px",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 130,
          top: 248,
          height: 158,
          alignItems: "center",
          color: "#f6f6f6",
          fontSize,
          fontWeight: 700,
        }}
      >
        {digits}
        <div
          style={{
            display: "flex",
            width: 104,
            height: 78,
            marginTop: fontSize * 0.4,
            backgroundImage: `url(data:image/png;base64,${unit.toString("base64")})`,
            backgroundSize: "104px 78px",
          }}
        />
      </div>
    </div>,
    size,
  );
};

const OGImage = async ({ params }: { params: Promise<{ id: string; locale: string }> }) => {
  const { id, locale } = await params;
  const lookup = await getGameResult(id);
  const t = await getTranslations({ locale, namespace: "Game" });

  if (lookup.status !== "found") {
    // 메신저와 CDN은 받은 미리보기를 오래 보관한다. 장애 중에는 "결과 없음"으로 읽히지 않는 게임 센터
    // 이름만 보여 주고 저장하지 않게 한다. 없는 결과도 기본값(1년, 변경 없음)으로 남기지 않는다.
    const isUnavailable = lookup.status === "unavailable";

    return new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#1e293b",
          color: "#fff",
          fontSize: 48,
        }}
      >
        {isUnavailable ? gameCenterTitle : t("resultNotFoundTitle")}
      </div>,
      {
        ...size,
        headers: { "Cache-Control": isUnavailable ? "no-store" : "public, max-age=60" },
      },
    );
  }

  const { result } = lookup;
  if (result.gameType === "SKY_DROP") return renderSkyDropScore(locale, result.score);
  const gameTitle = getShareGameTitle(result.gameType, t);
  const titleColor = "#FFD93D";
  const accentGradient = "linear-gradient(90deg, #FFD93D, #FF8E3C)";

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      {/* 게임 로고 */}
      <div
        style={{
          fontSize: 64,
          fontWeight: "bold",
          color: titleColor,
          marginBottom: 16,
          letterSpacing: "0.1em",
          display: "flex", // Flexbox for text alignment
        }}
      >
        {gameTitle}
      </div>

      {/* 구분선 */}
      <div
        style={{
          width: 120,
          height: 6,
          background: accentGradient,
          borderRadius: 3,
          margin: "24px 0",
        }}
      />

      {/* 점수 라벨 */}
      <div
        style={{
          fontSize: 28,
          color: "#9ca3af",
          marginBottom: 8,
        }}
      >
        {t("arcadeBasketball.score")}
      </div>

      {/* 점수 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
        }}
      >
        <div
          style={{
            fontSize: 140,
            fontWeight: 900,
            color: "white",
            letterSpacing: "0.1em",
            textShadow: `0 0 40px ${titleColor}80`, // Slight transparency
          }}
        >
          {result.score.toLocaleString()}
        </div>
      </div>

      {/* CTA */}
      <div
        style={{
          marginTop: 40,
          padding: "16px 48px",
          background: accentGradient,
          borderRadius: 16,
          fontSize: 28,
          fontWeight: "bold",
          color: "#1a1a2e",
          display: "flex",
        }}
      >
        {t("tryIt")}
      </div>

      {/* 브랜딩 */}
      <div
        style={{
          position: "absolute",
          bottom: 32,
          fontSize: 20,
          color: "#6b7280",
        }}
      >
        {siteHost}
      </div>
    </div>,
    { ...size },
  );
};

export default OGImage;
