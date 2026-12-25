import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  chatDefinitions,
  getChatNoEvidenceAnswer,
  getChatSimpleReply,
} from './chat-definition';
import {
  createResumeImportManifest,
  loadResumeSourceItemsFromEntry,
} from './import/resume-source-item-loader';
import { ResumeSourceItemChunker } from './indexing/resume-source-item-chunker';

describe('채팅 정의', () => {
  it('이력서 채팅은 문서 버전이 아니라 공개 불렛·사실·상세를 근거로 쓴다', () => {
    expect(chatDefinitions.resume.itemTypes).toEqual([
      'career_bullet',
      'career_fact',
      'project_detail',
    ]);
    expect(chatDefinitions.main.itemTypes).not.toContain('career_bullet');
    expect(chatDefinitions.main.itemTypes).not.toContain('career_fact');
  });

  it('이전 파일 원문은 보존하지만 공통 DB 이력서 채팅 근거에서 제외한다', () => {
    const manifest = createResumeImportManifest({
      repoRoot: resolve(__dirname, '../../../..'),
    });
    const entry = manifest.find((item) => item.id === 'app:resume-experience');
    if (!entry) throw new Error('공개 경험 원본 없음');
    expect(entry.sourceType).toBe('app_resume');
    expect(entry.locale).toBeUndefined();
    expect(chatDefinitions.resume.itemTypes).not.toContain(entry.itemType);
    expect(chatDefinitions.main.itemTypes).not.toContain(entry.itemType);

    const items = loadResumeSourceItemsFromEntry(entry);
    expect(items.length).toBeGreaterThan(0);
    expect(new Set(items.map((item) => item.sourceKey)).size).toBe(
      items.length,
    );
    const chunker = new ResumeSourceItemChunker();
    for (const item of items) {
      expect(item.status).toBe('active');
      expect(item.vectorize).toBe(true);
      expect(item.bodyText).toContain('근거:');
      const chunks = chunker.chunk(
        { sourceItemId: item.sourceKey, ...item },
        { chunkSize: 600, chunkOverlap: 80 },
      );
      expect(chunks).toHaveLength(1);
      expect(chunks[0].content).toBe(item.bodyText);
    }
  });

  describe.each(['main', 'resume'] as const)(
    '%s 채팅의 답변 규칙',
    (channel) => {
      const rules = chatDefinitions[channel].answerRules.join(' ');

      it('연락처 값 대신 README 화면의 실제 연락 버튼으로 안내한다', () => {
        const messages = JSON.parse(
          readFileSync(
            resolve(__dirname, '../../../web/messages/ko-KR.json'),
            'utf8',
          ),
        ) as { readmePage: { contact: string } };
        expect(rules).toContain('contact button on the README screen');
        expect(rules).toContain('/readme');
        expect(rules).toContain(`"${messages.readmePage.contact}"`);
        expect(rules).toContain('never state or guess them');
        expect(rules).not.toMatch(/@|\d{2,4}[-.\s]\d{3,4}[-.\s]\d{4}/);
      });

      it('회사·기간·학력은 경력 개요로 답하고 검색된 일부 문서를 전부로 말하지 않는다', () => {
        expect(rules).toContain(
          'One document titled "경력 개요" is always included',
        );
        expect(rules).toContain(
          'full career history, employment periods, education, or total years of experience',
        );
        expect(rules).toContain('do not compute a different total yourself');
        expect(rules).toContain(
          'do not present the projects or achievements found in them as everything the owner did',
        );
      });

      it('자료에 적힌 것보다 넓게 말하지 않고 한계 설명 절을 만들지 않는다', () => {
        expect(rules).toContain(
          'do not broaden a result to production use, all users, business impact, or other projects',
        );
        expect(rules).toContain(
          'Do not add a section of caveats, interpretation notes, or scope notes',
        );
      });

      it('채용 판단과 약점 질문에는 판단 대신 자료 내용을 요약한다', () => {
        expect(rules).toContain('do not give a verdict or recommendation');
        expect(rules).toContain('do not recast them as weaknesses or concerns');
        expect(rules).toContain('merely absent from the retrieved material');
      });
    },
  );

  it('이력서 채팅은 기록 메모와 과장 금지 규칙을 그대로 둔다', () => {
    expect(chatDefinitions.resume.answerRules[0]).toContain(
      'wrote these notes for private use',
    );
    expect(chatDefinitions.resume.answerRules[1]).toBe(
      'Do not claim impact, scale, ownership, or production status beyond what the documents state.',
    );
    expect(chatDefinitions.main.answerRules.join(' ')).not.toContain(
      'notes for private use',
    );
  });

  it.each(['ko-KR', 'en-US', 'ja-JP'])(
    '%s 인사·도움말·근거 부족 안내가 채팅별 주제를 따른다',
    (locale) => {
      for (const channel of ['main', 'resume'] as const) {
        const topic = chatDefinitions[channel].topics[locale];
        expect(getChatSimpleReply('Hello!', locale, channel)).toContain(topic);
        expect(getChatSimpleReply('help', locale, channel)).toContain(topic);
        expect(getChatNoEvidenceAnswer(locale, channel)).toContain(topic);
        expect(getChatSimpleReply('Thanks!', locale, channel)).toBeTruthy();
        expect(
          getChatSimpleReply('안녕, 프로젝트를 알려줘', locale, channel),
        ).toBeUndefined();
      }
      expect(getChatSimpleReply('Hello!', locale, 'main')).not.toEqual(
        getChatSimpleReply('Hello!', locale, 'resume'),
      );
    },
  );

  it('명시된 공개 원본마다 하나의 채팅 범위가 있고 사이트 자료를 실제로 읽는다', () => {
    const repoRoot = resolve(__dirname, '../../../..');
    const manifest = createResumeImportManifest({
      repoRoot,
      resumeWorkspaceRoot: '/resume',
    });
    for (const entry of manifest.filter(
      (item) =>
        item.visibility === 'public' &&
        item.vectorize &&
        item.status === 'active',
    )) {
      const channels = Object.values(chatDefinitions).filter(
        (definition) =>
          definition.sourceTypes.includes(entry.sourceType) &&
          definition.itemTypes.includes(entry.itemType),
      );
      expect(channels).toHaveLength(
        entry.itemType === 'public_resume_detail' ||
          entry.itemType === 'public_site_guide'
          ? 1
          : 0,
      );
    }
    const guide = manifest.find(
      (entry) => entry.itemType === 'public_site_guide',
    );
    expect(guide).toBeDefined();
    if (!guide) throw new Error('사이트 안내 원본 없음');
    const items = loadResumeSourceItemsFromEntry(guide);
    expect(items.length).toBeGreaterThan(0);
    expect(
      items.every((item) => item.status === 'active' && item.vectorize),
    ).toBe(true);
    expect(items.some((item) => item.bodyText.includes('/game/wordle'))).toBe(
      true,
    );
    const contactGuide = items.find((item) => item.bodyText.includes('연락처'));
    expect(contactGuide?.bodyText).toContain('/readme');
    expect(contactGuide?.bodyText).toContain('`연락하기` 버튼');
    expect(
      items.some((item) =>
        /@|\d{2,4}[-.\s]\d{3,4}[-.\s]\d{4}/.test(item.bodyText),
      ),
    ).toBe(false);
  });
});
