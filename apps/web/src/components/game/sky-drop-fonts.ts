import { Fredoka, Jua, M_PLUS_Rounded_1c } from "next/font/google";

// 점수와 로고의 숫자·영문은 Fredoka, 한글 제목은 Jua, 일본어 제목은 M PLUS Rounded로 맞춘다.
// 본문은 사이트 글꼴을 쓴다. 한글·일본어는 화면에 나온 글자 조각만 받도록 미리 불러오지 않는다.
const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-sky-latin",
});
const jua = Jua({ weight: "400", preload: false, variable: "--font-sky-korean" });
const rounded = M_PLUS_Rounded_1c({
  weight: "700",
  preload: false,
  variable: "--font-sky-japanese",
});

export const skyDropFontClass = `${fredoka.variable} ${jua.variable} ${rounded.variable}`;
