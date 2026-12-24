import assert from "node:assert/strict";
import test from "node:test";
import { getSignInReturnPath } from "./sign-in-return-path";

const host = "site.example";

test("같은 사이트의 화면이면 언어 구간을 뺀 경로를 돌려준다", () => {
  assert.equal(
    getSignInReturnPath("https://site.example/ko-KR/game/sky-drop", host),
    "/game/sky-drop",
  );
  assert.equal(
    getSignInReturnPath("https://site.example/ja-JP/game/arcade-basketball?mode=1#result", host),
    "/game/arcade-basketball?mode=1#result",
  );
  assert.equal(getSignInReturnPath("/en-US/game", host), "/game");
  assert.equal(getSignInReturnPath("https://site.example/en-US", host), "/");
  assert.equal(getSignInReturnPath("http://127.0.0.1:3000/ko-KR/game", "127.0.0.1:3000"), "/game");
  assert.equal(getSignInReturnPath("https://SITE.example/ko-KR/game", "Site.Example"), "/game");
});

test("다른 사이트나 사이트 화면이 아닌 주소는 쓰지 않는다", () => {
  for (const callbackUrl of [
    undefined,
    "",
    "https://other.example/ko-KR/game",
    "https://site.example.other.example/ko-KR/game",
    "https://site.example:8443/ko-KR/game",
    "https://user@other.example/ko-KR/game",
    "//other.example/ko-KR/game",
    "/\\other.example/ko-KR/game",
    "https://site.example/ko-KR//other.example",
    "https://site.example/ko-KR/\\other.example",
    "https://site.example/api/auth/signin",
    "https://site.example/game",
    "https://site.example/ko-KR/auth/error?error=OAuthCallbackError",
    "javascript:alert(1)",
    "data:text/html,<p>x</p>",
    "http://[",
  ]) {
    assert.equal(getSignInReturnPath(callbackUrl, host), null, String(callbackUrl));
  }
  assert.equal(getSignInReturnPath("https://site.example/ko-KR/game", null), null);
});
