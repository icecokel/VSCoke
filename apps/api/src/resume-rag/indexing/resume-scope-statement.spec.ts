import { removeResumeScopeStatements } from './resume-scope-statement';

const remove = (text: string, itemType = 'project_detail') =>
  removeResumeScopeStatements(text, itemType);

describe('removeResumeScopeStatements', () => {
  it('범위를 한정하는 문장만 빼고 앞뒤 문장은 그대로 둔다', () => {
    expect(
      remove(
        '검색 결과를 읽는 도구를 만들었습니다. 삭제를 실행하는 도구는 아닙니다. 운영자 3명이 사용했습니다.',
      ),
    ).toBe('검색 결과를 읽는 도구를 만들었습니다. 운영자 3명이 사용했습니다.');
  });

  it.each([
    '운영 반영이나 전체 준수를 뜻하지 않습니다.',
    '검색 결과의 완전성을 보장하지는 않습니다.',
    '모든 기기의 동작을 해결했다고 보지는 않습니다.',
    '구매 전환율의 변화는 별도로 측정하지 않았습니다.',
    '운영 시간 절감을 별도로 측정한 수치는 없습니다.',
    '현재 운영 상태를 뜻하지 않는다.',
  ])('범위 한정 문장을 뺀다: %s', (sentence) => {
    expect(remove(`화면을 개발했습니다. ${sentence}`)).toBe(
      '화면을 개발했습니다.',
    );
  });

  it('앞 절이 사실이면 그 절과 수치는 남긴다', () => {
    expect(
      remove(
        '비교에서는 LCP 1.3초→1.0초를 확인했으며 운영 사용자 전체의 통계는 아닙니다.',
      ),
    ).toBe('비교에서는 LCP 1.3초→1.0초를 확인했으며.');
  });

  it('앞 절도 부정이면 문장 전체를 뺀다', () => {
    expect(
      remove(
        '수치를 확인했습니다. 두 수치는 전후 값으로 합치지 않으며, 전환율 증가는 측정하지 않았습니다.',
      ),
    ).toBe('수치를 확인했습니다.');
  });

  it('동작을 설명하는 부정문은 남긴다', () => {
    const text =
      '실패해도 경고만 남겨 다른 작업에 영향을 주지 않는다. 단순 중계만으로는 문제가 해결되지 않는다고 판단했습니다.';
    expect(remove(text)).toBe(text);
  });

  it('문장이 모두 빠진 목록 항목은 줄째 없애고 코드 블록은 건드리지 않는다', () => {
    expect(
      remove(
        [
          '- 실제 운영 데이터를 사용한 서비스는 아닙니다.',
          '- 조회와 변경을 검증했습니다.',
          '```ts',
          '// 이 값은 설정이 아닙니다.',
          '```',
        ].join('\n'),
      ),
    ).toBe(
      [
        '- 조회와 변경을 검증했습니다.',
        '```ts',
        '// 이 값은 설정이 아닙니다.',
        '```',
      ].join('\n'),
    );
  });

  it('사이트 안내처럼 경력 자료가 아닌 항목은 거르지 않는다', () => {
    const text = '이 화면은 로그인이 필요한 화면이 아닙니다.';
    expect(remove(text, 'public_site_guide')).toBe(text);
    expect(removeResumeScopeStatements(text, undefined)).toBe(text);
  });
});
