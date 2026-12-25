"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCustomRouter } from "@/hooks/use-custom-router";
import { PixelJev } from "@/components/game/beat-jev-pixel-art";
import pixelStyles from "@/components/game/beat-jev-game.module.css";
import { useBeatJevAvailability } from "@/hooks/use-beat-jev-availability";
import { pokeLoungeSiteUrl } from "@/lib/site-url";
import { useEffect } from "react";

import { ChevronRight } from "lucide-react";

export default function GameDashboard() {
  const locale = useLocale();
  const t = useTranslations("Game");
  const tCards = useTranslations("home.cards");
  const { push, prefetch } = useCustomRouter();
  const isJevEnabled = useBeatJevAvailability();

  const games = [
    {
      id: "sky-drop",
      title: t("skyDrop.title"),
      description: t("skyDropDesc"),
      route: "/game/sky-drop",
    },
    {
      id: "wordle",
      title: t("wordleTitle"),
      description: t("wordleDesc"),
      route: "/game/wordle",
    },
    {
      id: "arcade-basketball",
      title: t("arcadeBasketball.title"),
      description: t("arcadeBasketball.description"),
      route: "/game/arcade-basketball",
    },
    {
      id: "beat-jev",
      title: t("beatJev.title"),
      description: t("beatJev.cardDescription"),
      route: "/game/beat-jev",
    },
  ].filter(game => game.id !== "beat-jev" || isJevEnabled === true);

  useEffect(() => {
    ["/game/sky-drop", "/game/wordle", "/game/arcade-basketball"].forEach(path => prefetch(path));
    if (isJevEnabled) prefetch("/game/beat-jev");
  }, [prefetch, isJevEnabled]);

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-start bg-slate-900 px-4 py-8 pb-[100px] md:justify-center md:p-4 md:pb-[100px]">
      <h1 className="mb-6 md:mb-12 text-2xl md:text-5xl font-bold text-white tracking-widest uppercase glow-text">
        {tCards("gameTitle")}
      </h1>

      <div className="grid w-full max-w-3xl grid-cols-1 gap-3 md:grid-cols-2 md:gap-6">
        <a
          href={`${pokeLoungeSiteUrl}/${locale}/game/poke-lounge`}
          className="group relative flex h-24 w-full cursor-pointer flex-row items-center justify-between rounded-2xl border-2 border-slate-700 bg-slate-800 p-4 text-left transition-all duration-300 hover:scale-105 hover:border-green-300 hover:bg-slate-700 md:h-64 md:flex-col md:justify-center md:p-6 md:text-center"
        >
          <div className="flex flex-col md:items-center">
            <h2 className="text-xl md:text-2xl font-bold text-white mb-1 md:mb-2 leading-tight">
              {t("pokeLoungeTitle")}
            </h2>
            <p className="text-xs md:text-base text-gray-400 group-hover:text-gray-200 transition-colors line-clamp-1 md:line-clamp-3">
              {t("pokeLoungeDesc")}
            </p>
          </div>
          <div className="md:hidden text-green-300">
            <ChevronRight className="w-6 h-6" />
          </div>
        </a>

        {games.map(game => (
          <button
            key={game.id}
            onClick={() => push(game.route)}
            onMouseEnter={() => prefetch(game.route)}
            onFocus={() => prefetch(game.route)}
            className={
              game.id === "beat-jev"
                ? pixelStyles.gameCard
                : "group relative flex h-24 w-full cursor-pointer flex-row items-center justify-between rounded-2xl border-2 border-slate-700 bg-slate-800 p-4 text-left transition-all duration-300 hover:scale-105 hover:border-green-300 hover:bg-slate-700 md:h-64 md:flex-col md:justify-center md:p-6 md:text-center"
            }
          >
            {game.id === "beat-jev" && <PixelJev className={pixelStyles.cardSprite} />}
            <div className="flex flex-col md:items-center">
              <h2
                className={
                  game.id === "beat-jev"
                    ? pixelStyles.cardTitle
                    : "text-xl md:text-2xl font-bold text-white mb-1 md:mb-2 leading-tight"
                }
              >
                {game.title}
              </h2>
              <p
                className={
                  game.id === "beat-jev"
                    ? pixelStyles.cardDescription
                    : "text-xs md:text-base text-gray-400 group-hover:text-gray-200 transition-colors line-clamp-1 md:line-clamp-3"
                }
              >
                {game.description}
              </p>
            </div>
            {/* 모바일에서만 보이는 화살표 아이콘 */}
            <div className="md:hidden text-green-300">
              <ChevronRight className="w-6 h-6" />
            </div>
          </button>
        ))}
      </div>
    </main>
  );
}
