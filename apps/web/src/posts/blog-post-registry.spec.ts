import assert from "node:assert/strict";
import test from "node:test";
import { NextIntlClientProvider } from "next-intl";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  blogPostDefinitions,
  getBlogPostDefinition,
  getRegisteredPostMetas,
} from "@/posts/blog-post-registry";
import ko from "../../messages/ko-KR.json";

test("TSX 블로그 레지스트리는 고유한 slug와 완전한 메타데이터를 제공한다", () => {
  const metas = getRegisteredPostMetas();
  const slugs = metas.map(post => post.slug);

  assert.equal(new Set(slugs).size, slugs.length);

  for (const post of metas) {
    assert.ok(post.slug.startsWith(`${post.category}/`));
    assert.ok(post.title);
    assert.ok(post.date);
    assert.ok(post.description);
    assert.ok(post.tags.length > 0);
    assert.ok(post.readingTime);
  }
});

test("TSX 블로그 레지스트리는 slug별 포스트 모듈을 로드한다", async () => {
  const definition = getBlogPostDefinition("journal/hello-world");

  assert.ok(definition);
  const postModules = await Promise.all(
    blogPostDefinitions.map(async postDefinition => postDefinition.load()),
  );

  for (const postModule of postModules) {
    assert.equal(typeof postModule.default, "function");
  }

  assert.equal(getBlogPostDefinition("journal/not-a-real-post"), null);
  assert.equal(blogPostDefinitions.length, 44);
});

test("블로그 본문에 마크다운 굵은 글씨 기호를 그대로 남기지 않는다", async () => {
  // tsx는 본문의 JSX를 전역 React를 쓰는 코드로 바꾼다.
  Object.assign(globalThis, { React });

  for (const definition of blogPostDefinitions) {
    const { default: Post } = await definition.load();
    const html = renderToStaticMarkup(
      NextIntlClientProvider({
        locale: "ko-KR",
        messages: ko,
        timeZone: "Asia/Seoul",
        children: createElement(Post),
      }),
    );
    const text = html.replace(/<(pre|code)\b[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "");

    // "** 참고" 처럼 뒤에 공백이 오는 것은 글쓴이가 붙인 주석 표시다.
    assert.doesNotMatch(text, /\*\*\S/, definition.slug);
  }
});
