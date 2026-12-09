import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderChatAnswer } from "./chat-answer";

const render = (content: string) =>
  renderToStaticMarkup(createElement("div", null, renderChatAnswer(content)));

test("빈 줄은 문단을 나누고 문단 안의 줄바꿈은 유지한다", () => {
  const html = render("첫 줄\n다음 줄\n\n둘째 문단");
  assert.equal((html.match(/<p>/g) ?? []).length, 2);
  assert.match(html, /<p>첫 줄<br\/>\n다음 줄<\/p>/);
  assert.match(html, /<p>둘째 문단<\/p>/);
});

test("불릿·번호·중첩 목록을 표시하고 시작 번호를 유지한다", () => {
  const html = render("- 하나\n- 둘\n  - 둘의 하위\n\n3. 셋부터\n4. 넷");
  assert.equal((html.match(/<ul>/g) ?? []).length, 2);
  assert.match(html, /<ol start="3">/);
  assert.deepEqual(
    [...html.matchAll(/<li[^>]*>([^<\n]*)/g)].map(match => match[1]),
    ["하나", "둘", "둘의 하위", "셋부터", "넷"],
  );
});

test("강조·기울임·취소선과 인라인 코드를 표시한다", () => {
  const html = render("**핵심** *부연* ~~이전~~ `RAG_TOP_K`");
  assert.match(html, /<strong>핵심<\/strong>/);
  assert.match(html, /<em>부연<\/em>/);
  assert.match(html, /<del>이전<\/del>/);
  assert.match(html, /<code>RAG_TOP_K<\/code>/);
});

test("제목은 페이지 제목 계층을 넘지 않도록 h3·h4로 낮춘다", () => {
  const html = render("# 큰 제목\n## 중간 제목\n### 작은 제목\n#### 더 작은 제목");
  assert.doesNotMatch(html, /<h[1256][\s>]/);
  assert.deepEqual(
    [...html.matchAll(/<(h[34])[^>]*>([^<]*)</g)].map(match => `${match[1]}:${match[2]}`),
    ["h3:큰 제목", "h3:중간 제목", "h4:작은 제목", "h4:더 작은 제목"],
  );
});

test("표는 가로 스크롤 영역 안에 표시한다", () => {
  const html = render("| 항목 | 값 |\n| --- | --- |\n| 경력 | 7년 |");
  assert.match(html, /<div class="overflow-x-auto"><table>/);
  assert.match(html, /<th>항목<\/th>/);
  assert.match(html, /<td>7년<\/td>/);
});

test("코드 블록 안의 마크다운은 해석하지 않는다", () => {
  const html = render("```text\n- literal\n**literal**\n```");
  assert.match(
    html,
    /<pre><code class="language-text">- literal\n\*\*literal\*\*\n<\/code><\/pre>/,
  );
  assert.doesNotMatch(html, /<(?:ul|strong)[\s>]/);
});

test("HTML과 링크·이미지·체크박스는 실행 요소나 주소 없이 글자로 표시한다", () => {
  const html = render(
    '<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[링크](javascript:alert(1)) https://example.test ![대체 글](https://example.test/x.png)\n\n- [x] 완료',
  );
  assert.doesNotMatch(html, /<(?:script|img|a|input)[\s>]/);
  assert.doesNotMatch(html, /javascript:|href=/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /링크 https:\/\/example\.test 대체 글/);
  assert.match(html, /완료/);
});

test("미완성 강조와 부분 문자열은 그대로 표시한다", () => {
  const answer = "**완성** 뒤 **아직 작성 중";
  for (let length = 0; length <= answer.length; length += 1) {
    assert.doesNotThrow(() => render(answer.slice(0, length)));
  }
  assert.match(render(answer), /<\/strong> 뒤 \*\*아직 작성 중/);
});

test("빈 입력은 빈 결과를 표시한다", () => {
  assert.match(render(""), /^<div><div class="[^"]+"><\/div><\/div>$/);
});
