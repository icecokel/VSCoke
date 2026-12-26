import assert from "node:assert/strict";
import { test } from "node:test";
import { findNextSkyDropMedal, findSkyDropMedal, getSkyDropMedal } from "./sky-drop-util";

test("Sky Drop 메달은 기준 점수에 닿는 순간 바뀌고 다음 목표를 함께 알려 준다", () => {
  assert.equal(findSkyDropMedal(3999), null);
  assert.equal(findNextSkyDropMedal(3999)?.key, "bronze");
  assert.equal(findSkyDropMedal(4000)?.key, "bronze");
  assert.equal(findNextSkyDropMedal(4000)?.key, "silver");
  assert.equal(findSkyDropMedal(8500)?.key, "star");
  assert.equal(findNextSkyDropMedal(8500), null);
  assert.equal(getSkyDropMedal(8000), "👑");
});
