import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const readSources = (directory: string, extension: string) => {
  const root = new URL(directory, import.meta.url);
  return readdirSync(root)
    .filter(name => name.endsWith(extension))
    .map(name => ({
      name: `${directory}${name}`,
      source: readFileSync(new URL(name, root), "utf8"),
    }));
};

// 코드 예제 안의 마크다운은 글자 그대로 보여 주는 것이 맞으므로 검사에서 뺀다.
const codeProp = /code=\{\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)\s*\}/g;
const linkEnd = /\]\(https?:(?:\/\/|&#47;&#47;)/;
const linkStart = /<PostParagraph>\s*(?:\{\s*")?[\s\u00a0]*\[[^\]<]*<\/PostParagraph>/;

const findRawMarkdownLink = (source: string): string | undefined => {
  const body = source.replace(codeProp, "");
  return (linkEnd.exec(body) ?? linkStart.exec(body))?.[0];
};

test("옮겨 온 링크 카드의 마크다운 조각을 찾아낸다", () => {
  assert.ok(findRawMarkdownLink('<PostParagraph>{" [Example title"}</PostParagraph>'));
  assert.ok(
    findRawMarkdownLink(
      "<PostParagraph>example.com](https:&#47;&#47;example.com/)</PostParagraph>",
    ),
  );
  assert.equal(
    findRawMarkdownLink('<PostCodeBlock code={"[Example](https://example.com/)"} />'),
    undefined,
  );
  assert.equal(
    findRawMarkdownLink(
      '<PostParagraph><PostLink href={"https://example.com/"}>Example</PostLink></PostParagraph>',
    ),
    undefined,
  );
});

test("블로그 글 본문에 마크다운 링크 기호가 그대로 남아 있지 않다", () => {
  const sources = [
    ...readSources("./dev/", ".tsx"),
    ...readSources("./journal/", ".tsx"),
    ...readSources("../../messages/posts/", ".json"),
  ];
  assert.ok(sources.length > 40);
  for (const { name, source } of sources) {
    assert.equal(findRawMarkdownLink(source), undefined, name);
  }
});
