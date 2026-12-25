// 경력 문서에는 "…를 뜻하지 않습니다", "…를 측정한 것은 아닙니다"처럼 결과의 범위를 한정하는
// 문장이 있다. 공개 화면에는 그대로 두되 채팅 답변에는 보이지 않게 하기로 했으므로 채팅 자료를
// 만들 때만 뺀다. 모델이 읽지 못한 문장은 답변에 나올 수 없어 프롬프트 지시만 둘 때보다 확실하다.
// 사이트 안내는 "랭킹 기능은 없다"처럼 부정문이 곧 안내 내용이라 경력 자료에서만 거른다.
const scopeStatementItemTypes = [
  'public_resume_detail',
  'project_detail',
  'career_bullet',
  'career_fact',
];

// "-지는 않습니다"는 대조를 나타내는 부정이라 범위 한정 문장에만 쓰인다. "영향을 주지 않는다" 같은
// 동작 설명은 남겨야 하므로 그 밖의 부정문은 범위를 가리키는 서술어만 고른다.
const scopeStatementEnding = new RegExp(
  `(?:${[
    '[가-힣]지는\\s*않(?:습니다|는다|았습니다|았다)',
    '(?:뜻|의미|보장|보증)하지\\s*않(?:습니다|는다)',
    '아닙니다|아니다',
    '(?:측정|검증|확인|계측|집계|비교)하지\\s*(?:않았|못했)(?:습니다|다)',
    '(?:수치|근거|기록|자료|데이터|통계)[는은가이도]\\s*없(?:습니다|다)',
  ].join('|')})[.!]?$`,
);

// "사실이며 …는 아닙니다"처럼 앞 절이 사실이면 그 절은 남긴다. 수치가 함께 사라지지 않게 하기
// 위해서다. 자료는 화면에 그대로 나가지 않으므로 남긴 절의 어미는 다듬지 않는다.
const leadingClausePattern = /^(.*[가-힣]며),?\s/;
const negativeLeadingClause = /(?:않|아니|없|못하)으?며$/;

const listMarkerOnly = /^\s*(?:[-*+]|\d+\.)\s*$/;
const codeFenceLine = /^\s*(?:```|~~~)/;

const removeFromSentence = (sentence: string): string => {
  if (!scopeStatementEnding.test(sentence.trimEnd())) return sentence;
  const leadingClause = leadingClausePattern.exec(sentence)?.[1];
  if (!leadingClause || negativeLeadingClause.test(leadingClause)) return '';
  return `${leadingClause}.`;
};

const removeFromLine = (line: string): string | undefined => {
  // 문장 부호 뒤 공백에서만 나눠 `1.3초`, `Next.js` 같은 표기는 한 문장으로 둔다.
  const parts = line.split(/(?<=[.!?])(\s+)/);
  let result = '';
  for (let index = 0; index < parts.length; index += 2) {
    const sentence = removeFromSentence(parts[index]);
    if (sentence) result += sentence + (parts[index + 1] ?? '');
  }
  result = result.trimEnd();
  if (result === line.trimEnd()) return line;
  return listMarkerOnly.test(result) || !result ? undefined : result;
};

export const removeResumeScopeStatements = (
  text: string,
  itemType: string | undefined,
): string => {
  if (!itemType || !scopeStatementItemTypes.includes(itemType)) return text;
  let isInCodeFence = false;
  return text
    .split('\n')
    .flatMap((line) => {
      if (codeFenceLine.test(line)) {
        isInCodeFence = !isInCodeFence;
        return [line];
      }
      if (isInCodeFence) return [line];
      const result = removeFromLine(line);
      return result === undefined ? [] : [result];
    })
    .join('\n');
};
