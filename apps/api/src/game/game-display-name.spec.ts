import { formatGameDisplayName } from './game-display-name';

describe('formatGameDisplayName', () => {
  it.each([
    ['길동', '홍', '홍길동'],
    ['太郎', '山田', '山田太郎'],
    ['たろう', 'やまだ', 'やまだたろう'],
    ['ジョー', 'ヤマダ', 'ヤマダジョー'],
    [' 길동 ', ' 홍 ', '홍길동'],
  ])(
    '한글·한자·가나 이름 %s와 성 %s를 성+이름 %s로 붙인다',
    (firstName, lastName, expected) => {
      expect(formatGameDisplayName(firstName, lastName)).toBe(expected);
    },
  );

  it.each([
    ['Gil', 'Dong', 'Gil Dong'],
    ['길동', 'Hong', '길동 Hong'],
    ['Gil', '홍', 'Gil 홍'],
    ['길동 A', '홍', '길동 A 홍'],
  ])(
    '다른 문자가 섞인 이름 %s와 성 %s는 이름 성 순서 %s를 유지한다',
    (firstName, lastName, expected) => {
      expect(formatGameDisplayName(firstName, lastName)).toBe(expected);
    },
  );

  it.each([
    ['길동', '', '길동'],
    ['', '홍', '홍'],
    ['Gil', ' ', 'Gil'],
    ['', '', ''],
  ])(
    '한쪽이 비면 %j와 %j 중 있는 쪽만 쓴다',
    (firstName, lastName, expected) => {
      expect(formatGameDisplayName(firstName, lastName)).toBe(expected);
    },
  );
});
