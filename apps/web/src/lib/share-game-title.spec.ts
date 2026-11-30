import assert from "node:assert/strict";
import { test } from "node:test";
import { getShareGameTitle } from "./share-game-title";

test("공유 결과의 게임 종류를 게임 이름으로 바꾼다", () => {
  const t = (key: string) => `t:${key}`;
  assert.equal(getShareGameTitle("SKY_DROP", t), "t:skyDrop.title");
  assert.equal(getShareGameTitle("ARCADE_BASKETBALL", t), "t:arcadeBasketball.title");
  assert.equal(getShareGameTitle("BLOCK_TOWER", t), "Game Center");
});
