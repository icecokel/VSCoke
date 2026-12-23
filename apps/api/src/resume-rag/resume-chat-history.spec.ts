import { shouldResolveResumeChatReference } from './resume-chat-history';

describe('shouldResolveResumeChatReference', () => {
  it.each([
    '거기서 맡은 역할은?',
    '그 프로젝트에서 쓴 기술은?',
    '해당 회사에서는 얼마나 일했어?',
    '방금 말한 프로젝트를 더 알려줘',
    '지금 답변에서 가장 어려웠던 건 뭐야?',
    '아까 말한 회사는 어디야?',
    '그 일에서 맡은 역할은?',
    '그중 가장 큰 성과는?',
    '그럼 사용한 기술은?',
    '위에서 언급한 디자인 시스템은 뭐야?',
    '네가 설명한 성과의 근거는?',
  ])(
    '앞선 대화를 가리키는 한국어 질문 "%s"를 후속 질문으로 본다',
    (question) => {
      expect(shouldResolveResumeChatReference(question)).toBe(true);
    },
  );

  it.each([
    'Tell me more about it',
    'What was the hardest part of that project?',
    'What did he do there?',
    'How long was he there?',
    'Can you elaborate on that?',
    'Why was that difficult?',
    'Which one had the biggest impact?',
    'What stack did they use?',
    'You just mentioned a design system. What does it cover?',
    'Summarize your previous answer in one sentence',
    'Can you shorten the last answer?',
  ])('앞선 대화를 가리키는 영어 질문 "%s"를 후속 질문으로 본다', (question) => {
    expect(shouldResolveResumeChatReference(question)).toBe(true);
  });

  it.each([
    'さっきのプロジェクトについて教えてください',
    '先ほど話した会社はどこですか？',
    'そこでの役割は何ですか？',
    'その中で一番難しかったことは？',
    'それはいつのことですか？',
    '今の回答をもう少し詳しく教えてください',
    '前の会社では何をしましたか？',
  ])(
    '앞선 대화를 가리키는 일본어 질문 "%s"를 후속 질문으로 본다',
    (question) => {
      expect(shouldResolveResumeChatReference(question)).toBe(true);
    },
  );

  it.each([
    'Oprimed에서 어떤 업무를 했어?',
    '정확한 수치는?',
    '이제 주제를 바꿔서 내일 비트코인 가격을 알려줘',
    '블로그 프로젝트의 기술 스택은?',
    '로그 일괄 처리 경험이 있어?',
    '서버 위에서 돌아가는 배치 작업 경험은?',
    'IT 스타트업에서 일한 경험이 있어?',
    'What did you work on at Oprimed?',
    'Describe your healthcare domain experience',
    'Is there any backend experience?',
    'Are there projects that used React?',
    'Has there been any work on accessibility?',
    'What is the site built with?',
    'How did he improve the response time?',
    'Oprimedではどんな業務をしましたか？',
    '医療ドメイン経験を説明してください',
    'それぞれの会社で何をしましたか？',
    '経歴をそのまま一覧で見せてください',
  ])('스스로 뜻이 통하는 질문 "%s"는 후속 질문으로 보지 않는다', (question) => {
    expect(shouldResolveResumeChatReference(question)).toBe(false);
  });
});
