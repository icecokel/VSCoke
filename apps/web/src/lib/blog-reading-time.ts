// 글 정보의 읽기 시간("9 min read")에서 분만 꺼내 화면 언어로 다시 표시한다.
export const getReadingMinutes = (readingTime: string): number | null => {
  const minutes = readingTime.match(/^(\d+) min read$/)?.[1];
  return minutes ? Number(minutes) : null;
};
