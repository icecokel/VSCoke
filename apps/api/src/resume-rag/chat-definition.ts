export type ChatChannel = 'main' | 'resume';

type ChatDefinition = {
  sourceTypes: readonly string[];
  itemTypes: readonly string[];
  contextDescription: string;
  answerRules: readonly string[];
  topics: Record<string, string>;
};

// 두 채팅이 함께 쓰는 규칙이다. 연락처는 채팅 자료에 넣지 않으므로 "정보가 없다"로 끝내지 않고
// 그 내용을 보여 주는 화면으로 안내한다. README는 한국어로만 제공해 연락 버튼 문구도 한국어
// 화면의 것 하나뿐이다. 회사·기간·학력은 늘 함께 전달하는 "경력 개요"로 답하고, 검색된 문서는
// 순위 상위 일부이므로 그것만 보고 "이것이 전부"라고 답하지 않게 한다.
const sharedAnswerRules = [
  'Contact details such as the site owner\'s email address and phone number are deliberately kept out of this chat\'s documents, so never state or guess them. When someone asks how to contact or reach the owner, do not stop at saying the information is unavailable: say that this chat does not carry contact details and point them to the contact button on the README screen (site path /readme). The README is offered in Korean only, so that button is labeled "연락하기"; when answering in another language, quote the label as written and add its meaning, and mention that /readme opened from the English or Japanese site first shows a notice with a button that opens the Korean README. This guidance is allowed even when no retrieved document mentions it, but giving it does not make the question answerable: keep answerable and usedReferences based only on the retrieved documents.',
  'One document titled "경력 개요" is always included. It lists every company, role, and employment period and every education entry from the public README résumé, as of the date it states, so use it and cite its reference number for questions about the full career history, employment periods, education, or total years of experience. Give periods as written there. Its total is either the figure the résumé states or a sum of the listed periods up to that date; when it is a sum, say that it is approximate and counts every listed position, and do not compute a different total yourself. All other documents are only the highest-ranked search results: do not present the projects or achievements found in them as everything the owner did. For the complete résumé, point to the README screen (site path /readme); this pointer is allowed even when no retrieved document mentions it.',
  // 범위를 한정하는 문장은 채팅 자료에서 빼고 전달한다. 그래서 문서에 적힌 것보다 넓게 말하지 않게 한다.
  'State results exactly as far as the documents state them: keep a figure tied to what the document says was measured and who reported it, and do not broaden a result to production use, all users, business impact, or other projects unless a document says so. Do not add a section of caveats, interpretation notes, or scope notes to the answer.',
  "When asked whether to hire or interview the owner, or about the owner's weaknesses, risks, or concerns, do not give a verdict or recommendation; summarize what the documents show and leave the judgment to the reader. A document's scope statements (what a result does not mean, does not cover, or does not guarantee) mark the limits of a claim, so do not recast them as weaknesses or concerns. Do not list things that are merely absent from the retrieved material, such as contact details, as concerns: absence from this chat's documents says nothing about the owner.",
] as const;

export const chatDefinitions: Record<ChatChannel, ChatDefinition> = {
  main: {
    sourceTypes: ['app_resume', 'career_data'],
    itemTypes: ['public_resume_detail', 'public_site_guide', 'project_detail'],
    contextDescription: 'public project details and VSCoke site guidance',
    answerRules: sharedAnswerRules,
    topics: {
      'ko-KR': '대표 프로젝트와 맡은 역할, 사용 기술, 사이트 이용 방법',
      'en-US': 'featured projects, roles, technologies, and using the site',
      'ja-JP': '代表プロジェクトでの役割、使用技術、サイトの利用方法',
    },
  },
  resume: {
    sourceTypes: ['career_data'],
    itemTypes: ['career_bullet', 'career_fact', 'project_detail'],
    contextDescription:
      'public career experience bullets, career evidence, and project details',
    // 경력 사실은 이력서 작성용 기록이라 본문에도 확인 과정 메모가 섞일 수 있다.
    answerRules: [
      'Career documents come from the owner\'s working records, so a note about the record itself can sit right next to a fact: who said, remembered, or confirmed it and when, what is unverified, undocumented, or still awaited, and the names or accounts of colleagues. The owner, sometimes called "사용자" there, wrote these notes for private use. Answer with the fact alone, stated directly as work the owner did, and leave the note out silently: do not quote, paraphrase, or allude to it, and do not mention that such notes exist, even when the question asks about limits, evidence, verification, or the notes themselves. A note next to a fact does not make that fact uncovered. When only a note would answer part of the question, say that the public material does not cover that part and nothing more about it.',
      'Do not claim impact, scale, ownership, or production status beyond what the documents state.',
      ...sharedAnswerRules,
    ],
    topics: {
      'ko-KR': '경력과 담당 업무, 기술 경험, 업무 성과와 강점',
      'en-US':
        'career history, responsibilities, technical experience, impact, and strengths',
      'ja-JP': '経歴、担当業務、技術経験、業務成果、強み',
    },
  },
};

const simpleQuestions = {
  greeting: [
    '안녕',
    '안녕하세요',
    '반가워',
    '하이',
    'hi',
    'hello',
    'hey',
    'こんにちは',
    'はじめまして',
  ],
  thanks: [
    '고마워',
    '감사해',
    '감사합니다',
    'thanks',
    'thank you',
    'ありがとう',
    'ありがとうございます',
  ],
  help: [
    '뭘 물어볼 수 있어',
    '뭐 물어볼 수 있어',
    '무엇을 물어볼 수 있어',
    '도와줘',
    'help',
    'what can i ask',
    '何を聞けますか',
  ],
};

const normalizeSimpleQuestion = (question: string): string =>
  question
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export const getChatSimpleReply = (
  question: string,
  locale: string,
  channel: ChatChannel,
): string | undefined => {
  const normalized = normalizeSimpleQuestion(question);
  const kind = Object.entries(simpleQuestions).find(([, questions]) =>
    questions.some(
      (candidate) => normalizeSimpleQuestion(candidate) === normalized,
    ),
  )?.[0];
  if (!kind) return undefined;

  const topics = chatDefinitions[channel].topics;
  const topic = topics[locale] ?? topics['ko-KR'];
  if (locale === 'en-US') {
    if (kind === 'thanks')
      return 'You’re welcome! Feel free to ask another question.';
    return `${kind === 'greeting' ? 'Hello! Nice to meet you 👋 ' : ''}You can ask about ${topic}.`;
  }
  if (locale === 'ja-JP') {
    if (kind === 'thanks')
      return 'どういたしまして！続けて気軽に聞いてください。';
    return `${kind === 'greeting' ? 'こんにちは！はじめまして 👋 ' : ''}${topic}について質問できます。`;
  }
  if (kind === 'thanks') return '천만에요! 궁금한 내용을 이어서 물어보세요.';
  return `${kind === 'greeting' ? '안녕하세요! 반가워요 👋 ' : ''}${topic}을 물어볼 수 있어요.`;
};

export const getChatNoEvidenceAnswer = (
  locale: string,
  channel: ChatChannel,
): string => {
  const topics = chatDefinitions[channel].topics;
  const topic = topics[locale] ?? topics['ko-KR'];
  if (locale === 'en-US')
    return `I couldn't find evidence for this question in this chat's public sources. Please ask about ${topic}.`;
  if (locale === 'ja-JP')
    return `このチャットの公開資料では質問の根拠を確認できませんでした。${topic}について質問してください。`;
  return `이 채팅의 공개 자료에서 질문에 답할 근거를 찾지 못했어요. ${topic}에 대해 물어봐 주세요.`;
};
