import assert from "node:assert/strict";
import { test } from "node:test";
import { splitCareerAchievement } from "./career-achievement";

test("마지막 기술 목록 줄을 요약과 기술로 나눈다", () => {
  assert.deepEqual(
    splitCareerAchievement("Synthetic summary\nSecond line\n기술: Alpha, Beta ,Gamma"),
    {
      summary: "Synthetic summary\nSecond line",
      skills: ["Alpha", "Beta", "Gamma"],
    },
  );
  assert.deepEqual(splitCareerAchievement("Synthetic summary\nTech：Alpha"), {
    summary: "Synthetic summary",
    skills: ["Alpha"],
  });
  assert.deepEqual(splitCareerAchievement("技術: Alpha,, Beta\n"), {
    summary: "",
    skills: ["Alpha", "Beta"],
  });
});

test("기술 목록 줄만 있으면 요약은 비어 있다", () => {
  assert.deepEqual(splitCareerAchievement("기술: Alpha, Beta"), {
    summary: "",
    skills: ["Alpha", "Beta"],
  });
});

test("마지막 줄이 기술 목록이 아니면 나누지 않는다", () => {
  assert.equal(splitCareerAchievement("Synthetic summary"), null);
  assert.equal(splitCareerAchievement("기술: Alpha\nSynthetic summary"), null);
  assert.equal(splitCareerAchievement("Synthetic summary 기술: Alpha"), null);
  assert.equal(splitCareerAchievement("Alpha · Beta"), null);
});
