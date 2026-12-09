import { createElement, Fragment, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

const answerClassName = [
  "space-y-3 [&_h3]:text-base [&_h3]:font-semibold [&_h4]:font-semibold [&_strong]:font-semibold",
  "[&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5",
  "[&_li_ol]:mt-1 [&_li_ul]:mt-1 [&_li>p+p]:mt-2",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-gray-600 [&_blockquote]:pl-3 [&_blockquote]:text-gray-300",
  "[&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em]",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-black/40 [&_pre]:p-3 [&_pre]:text-xs [&_pre]:leading-5",
  "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[1em] [&_hr]:border-gray-700",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-[0.9em]",
  "[&_td]:border-b [&_td]:border-gray-800 [&_td]:px-2 [&_td]:py-1 [&_td]:align-top",
  "[&_th]:border-b [&_th]:border-gray-600 [&_th]:px-2 [&_th]:py-1 [&_th]:font-semibold",
].join(" ");

// AI 답변은 신뢰할 수 없는 입력이다. 원시 HTML은 react-markdown이 글자로 바꾸고, 링크·이미지는
// 근거 없이 만들어진 주소일 수 있어 주소를 버리고 글자만 남긴다. 채팅 안에서 페이지 제목 계층을
// 흐리지 않도록 마크다운 제목은 h3·h4로 낮춘다.
const components: Components = {
  h1: ({ children }) => createElement("h3", null, children),
  // 각주 제목은 react-markdown이 sr-only 클래스로 숨기므로 클래스를 유지한다.
  h2: ({ children, className }) => createElement("h3", { className }, children),
  h3: ({ children }) => createElement("h4", null, children),
  h5: ({ children }) => createElement("h4", null, children),
  h6: ({ children }) => createElement("h4", null, children),
  table: ({ children }) =>
    createElement("div", { className: "overflow-x-auto" }, createElement("table", null, children)),
  a: ({ children }) => createElement(Fragment, null, children),
  img: ({ alt }) => createElement(Fragment, null, alt),
  // GFM 작업 목록의 체크박스는 답변에서 조작할 대상이 아니다.
  input: () => null,
};

export const renderChatAnswer = (content: string): ReactNode =>
  createElement(
    "div",
    { className: answerClassName },
    createElement(Markdown, { remarkPlugins: [remarkGfm, remarkBreaks], components }, content),
  );
