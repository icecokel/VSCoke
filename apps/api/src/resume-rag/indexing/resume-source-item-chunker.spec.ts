import { ResumeSourceItemChunker } from './resume-source-item-chunker';

describe('ResumeSourceItemChunker', () => {
  const chunker = new ResumeSourceItemChunker();

  it('returns no chunks for empty text', () => {
    expect(
      chunker.chunk({
        sourceItemId: 'item-1',
        bodyText: '   ',
        metadata: {},
      }),
    ).toEqual([]);
  });

  it('normalizes whitespace and keeps chunk order stable', () => {
    const chunks = chunker.chunk(
      {
        sourceItemId: 'item-1',
        bodyText: 'First paragraph.\r\n\r\n\r\nSecond paragraph.',
        metadata: { sectionPath: 'A' },
      },
      { chunkSize: 18, chunkOverlap: 0 },
    );

    expect(chunks.map((chunk) => chunk.content)).toEqual([
      'First paragraph.',
      'Second paragraph.',
    ]);
    expect(chunks[0].citationMetadata).toEqual({ sectionPath: 'A' });
  });
  it('경력 자료는 범위를 한정하는 문장을 빼고 청크를 만든다', () => {
    const bodyText =
      '검색 도구를 만들었습니다. 탐지 정확도를 의미하는 수치는 아닙니다.';
    const contentOf = (itemType: string) =>
      chunker
        .chunk({ sourceItemId: 'item-1', itemType, bodyText, metadata: {} })
        .map((chunk) => chunk.content);

    expect(contentOf('project_detail')).toEqual(['검색 도구를 만들었습니다.']);
    expect(contentOf('public_site_guide')).toEqual([bodyText]);
  });

  it('MDX 상세의 JSX 블록은 태그 없이 대체 텍스트와 캡션만 청크에 남긴다', () => {
    const chunks = chunker.chunk(
      {
        sourceItemId: 'detail-1',
        bodyText: [
          '레이아웃을 바꿨습니다.',
          '',
          '<figure className="my-6">',
          '  <img src="/a.png" alt="전환 전 화면" className="w-full" />',
          '  <figcaption className="mt-3">전환 비교</figcaption>',
          '</figure>',
        ].join('\n'),
        metadata: { slug: 'detail' },
      },
      { chunkSize: 600, chunkOverlap: 80 },
    );

    expect(chunks.map((chunk) => chunk.content)).toEqual([
      '레이아웃을 바꿨습니다.\n\n전환 전 화면\n전환 비교',
    ]);
  });

  it('독립 사실은 작은 chunkSize에서도 사실과 수치를 분리하지 않는다', () => {
    const bodyText =
      '합성 회사 · 합성 프로젝트\n\n렌더링을 개선했다\n\n수치: 10 ms';
    expect(
      chunker
        .chunk(
          { sourceItemId: 'fact', bodyText, metadata: { factId: 'fact-id' } },
          { chunkSize: 12 },
        )
        .map((chunk) => chunk.content),
    ).toEqual([bodyText]);
    expect(() =>
      chunker.chunk({
        sourceItemId: 'fact',
        bodyText: 'x'.repeat(4001),
        metadata: { factId: 'fact-id' },
      }),
    ).toThrow('atomic context limit');
  });
});
