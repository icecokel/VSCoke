import type { ReactNode } from "react";

interface InlineCodeTextProps {
  text: string;
}

/** 이력서 문장은 평문으로 저장되지만 `Promise.all`처럼 백틱으로 감싼 코드가 섞여 있다. */
export const InlineCodeText = ({ text }: InlineCodeTextProps): ReactNode =>
  text
    .split(/`([^`]+)`/)
    .map((part, index) => (index % 2 === 1 ? <code key={index}>{part}</code> : part));
