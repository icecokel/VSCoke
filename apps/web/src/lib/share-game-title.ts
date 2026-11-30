// 공유 결과의 게임 종류를 화면 언어의 게임 이름으로 바꾼다. 모르는 종류는 Game Center로 둔다.
export const getShareGameTitle = (
  gameType: string,
  t: (key: "skyDrop.title" | "arcadeBasketball.title") => string,
): string => {
  if (gameType === "SKY_DROP") return t("skyDrop.title");
  if (gameType === "ARCADE_BASKETBALL") return t("arcadeBasketball.title");
  return "Game Center";
};
