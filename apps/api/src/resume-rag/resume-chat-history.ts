export type ResumeChatHistoryMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export const RESUME_CHAT_HISTORY_TURNS = 6;
export const RESUME_CHAT_HISTORY_CHARACTERS = 12_000;
export const RESUME_CHAT_STORED_TURNS = 50;
export const RESUME_CHAT_RETENTION_DAYS = 30;

export const buildResumeChatHistory = (
  turns: ReadonlyArray<{ question: string; answer: string }>,
): ResumeChatHistoryMessage[] => {
  const selected: ResumeChatHistoryMessage[][] = [];
  let remaining = RESUME_CHAT_HISTORY_CHARACTERS;
  for (const turn of turns.slice(-RESUME_CHAT_HISTORY_TURNS).reverse()) {
    const question = turn.question.slice(0, Math.min(1000, remaining));
    remaining -= question.length;
    const answer = turn.answer.slice(0, Math.min(4000, remaining));
    remaining -= answer.length;
    if (!question || !answer) break;
    selected.unshift([
      { role: 'user', content: question },
      { role: 'assistant', content: answer },
    ]);
    if (remaining === 0) break;
  }
  return selected.flat();
};

const englishAuxiliary =
  "(?:is|are|was|were|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|will|would|has|have|had|can|could|should|might|may)";

// 이전 대화를 가리키는 말이 있을 때만 검색 질문을 재작성한다. 재작성은 모델 호출이라 이력이 있는
// 모든 질문에 하지 않는다. 한글 한 글자 지시어는 `블로그 프로젝트`의 `그`처럼 다른 낱말의 끝과 겹치지
// 않게 낱말 첫머리에서만 찾는다.
const resumeReferencePatterns = [
  /(?<!\p{Script=Hangul})(그|해당|위|앞서|이전)\s*(프로젝트|경험|회사|역할|기술|업무|작업|제품|서비스|문제|성과|내용|사례)/u,
  /(?<!\p{Script=Hangul})그\s+\p{Script=Hangul}/u,
  /(거기|그곳|그때|그걸|그거|그것|그쪽)/,
  /(?<!\p{Script=Hangul})(그게|그건|그중|그런|그럼|그러면|그렇다면)/u,
  /(방금|아까|조금\s*전|좀\s*전)/,
  /(?<!\p{Script=Hangul})(앞|위)에서\s*(말|언급|설명|답|얘기|이야기|소개)/u,
  /(말한|말했던|말씀하신|언급한|언급했던|설명한|설명했던|얘기한|얘기했던|이야기한|이야기했던|답변한|답변했던)/,
  /(?<!\p{Script=Hangul})(지금|이번|이전|직전|마지막|위|그|이)\s*(답변|대답)/u,
  /\b(that|those|previous|earlier|above)\s+(project|projects|experience|experiences|company|companies|role|roles|technology|technologies|work|product|products|service|services|problem|problems|result|results|achievement|achievements|case|cases|one|ones|part|point)\b/i,
  // 대문자 `IT`(정보기술)는 대명사가 아니므로 대소문자를 가린다.
  /\b([Ii]ts?|[Tt]hey|[Tt]hem|[Tt]heir)\b/,
  /\b(about|on|of|with|for|from|in|at)\s+(that|those)\b/i,
  /\b(is|are|was|were|do|does|did|has|have|had|can|could|would|will)\s+(that|those|these)\b/i,
  /\b(that|this|those|these)\s*(?:$|[?.!,])/i,
  /\b(which|first|second|third|last|other|same)\s+ones?\b/i,
  /\byou\s+(?:(?:just|already|have|had)\s+)*(said|mentioned|described|explained|listed|told|answered|covered)\b/i,
  /\b(mentioned|described|listed|explained|said|covered)\s+(above|earlier|before|previously)\b/i,
  // `the response time`처럼 성능을 묻는 말과 겹치지 않게 the는 last·previous 등이 붙을 때만 본다.
  /\b(your|that|this|(?:the|your)\s+(?:last|previous|earlier|prior))\s+(answer|response|reply)\b/i,
  // `Is there any…`의 there는 장소가 아니라 존재를 묻는 말이다. 문장 끝이거나 조동사와 붙지 않은
  // there만 앞선 장소를 가리키는 말로 본다.
  /\bthere\s*(?:$|[?.!,;:])/i,
  new RegExp(
    `(?<!\\b${englishAuxiliary}\\s+)\\bthere\\b(?!['’]|\\s+(?:${englishAuxiliary}|be|been)\\b)`,
    'i',
  ),
  /(あの|前の)(プロジェクト|経験|会社|役割|技術|仕事|製品|サービス|問題|成果|事例)/,
  // `そのまま`(그대로)와 `それぞれ`(각각)는 앞선 대화를 가리키지 않는다.
  /(その(?!まま)|そこ|それ(?!ぞれ)|さっき|さきほど|先ほど|先程|上記|前述)/,
  /(今|いま|直前|前|上)の(回答|答え|返答|説明|話)/,
] as const;

export const shouldResolveResumeChatReference = (question: string): boolean =>
  resumeReferencePatterns.some((pattern) => pattern.test(question));
