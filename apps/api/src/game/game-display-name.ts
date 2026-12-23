// 장음 부호(ー)는 문자 체계가 공통으로 분류되지만 가타카나 이름에 쓰인다.
const eastAsianNamePattern =
  /^[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;

// 로그인 계정은 이름(given name)과 성(family name)을 따로 준다. 한국·중국·일본식 이름은
// 성을 앞에 붙여 쓰므로 `이름 성` 순서로 이으면 "길동 홍"처럼 뒤집혀 보인다.
export const formatGameDisplayName = (
  firstName: string,
  lastName: string,
): string => {
  const givenName = firstName.trim();
  const familyName = lastName.trim();
  if (
    eastAsianNamePattern.test(givenName) &&
    eastAsianNamePattern.test(familyName)
  )
    return `${familyName}${givenName}`;
  return `${givenName} ${familyName}`.trim();
};
