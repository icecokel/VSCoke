import assert from "node:assert/strict";
import { test } from "node:test";
import { startResumeFixture } from "./playwright-resume-fixture.mjs";

test("취미 fixture는 목록·상세와 여러 라운드·검색 재료를 제공한다", async () => {
  const { server, url } = await startResumeFixture();
  try {
    const beansResponse = await fetch(`${url}/espresso-history/beans`);
    assert.equal(beansResponse.status, 200);
    const { data: beans } = await beansResponse.json();
    assert.equal(beans.length, 2);
    assert.equal(beans[0].name, "프릳츠 잘 되어 가시나");
    assert.deepEqual(
      beans[0].logs[0].rounds.map((round: { roundNumber: number }) => round.roundNumber),
      [1, 2, 3, 4],
    );
    const detail = await fetch(`${url}/espresso-history/beans/${beans[0].id}`);
    assert.deepEqual(await detail.json(), { success: true, data: beans[0] });
    assert.equal((await fetch(`${url}/espresso-history/beans/missing`)).status, 404);

    const recipesResponse = await fetch(`${url}/recipes`);
    assert.equal(recipesResponse.status, 200);
    const { data: recipes } = await recipesResponse.json();
    assert.equal(recipes.length, 8);
    assert.equal(
      recipes.filter((recipe: { ingredients: string[] }) =>
        recipe.ingredients.some(ingredient => ingredient.includes("돼지고기")),
      ).length,
      2,
    );
    assert.ok(recipes.some((recipe: { name: string }) => recipe.name === "고추장 불고기"));
    const recipeDetail = await fetch(`${url}/recipes/${recipes[0].id}`);
    assert.deepEqual(await recipeDetail.json(), { success: true, data: recipes[0] });
    assert.equal((await fetch(`${url}/recipes/missing`)).status, 404);
  } finally {
    server.close();
  }
});

test("취미 장애 제어는 이력서와 독립적이며 정상 응답으로 복구된다", async () => {
  const { server, url } = await startResumeFixture();
  try {
    const paths = [
      "/recipes",
      "/recipes/missing",
      "/espresso-history/beans",
      "/espresso-history/beans/bean-fritz-jal-doeeo-gasina",
    ];
    const setAvailable = async (available: boolean) => {
      assert.equal(
        (
          await fetch(`${url}/__test__/hobby-availability?available=${available}`, {
            method: "POST",
          })
        ).status,
        204,
      );
    };
    await setAvailable(false);
    for (const path of paths) {
      const response = await fetch(`${url}${path}`);
      assert.equal(response.status, 530);
      assert.deepEqual(await response.json(), { success: false });
    }
    assert.equal((await fetch(`${url}/resume`)).status, 200);
    await setAvailable(true);
    assert.equal((await fetch(`${url}/recipes`)).status, 200);
    assert.equal((await fetch(`${url}/espresso-history/beans`)).status, 200);
  } finally {
    server.close();
  }
});

test("게임 결과 fixture는 결과 조회와 장애 제어·복구를 제공한다", async () => {
  const { server, url } = await startResumeFixture();
  try {
    const resultPath = "/game/result/5b0e6f0a-3f3c-4c58-9d0e-0a1b2c3d4e02";
    const missingPath = "/game/result/00000000-0000-4000-8000-000000000000";
    const setAvailable = (available: boolean) =>
      fetch(`${url}/__test__/game-result-availability?available=${available}`, { method: "POST" });

    const found = await fetch(`${url}${resultPath}`);
    assert.equal(found.status, 200);
    assert.equal((await found.json()).data.gameType, "ARCADE_BASKETBALL");
    assert.equal((await fetch(`${url}${missingPath}`)).status, 404);

    assert.equal((await setAvailable(false)).status, 204);
    assert.equal((await fetch(`${url}${resultPath}`)).status, 530);
    assert.equal((await fetch(`${url}${missingPath}`)).status, 530);
    assert.equal((await fetch(`${url}/recipes`)).status, 200);

    assert.equal((await setAvailable(true)).status, 204);
    assert.equal((await fetch(`${url}${resultPath}`)).status, 200);
  } finally {
    server.close();
  }
});

test("이력서 fixture는 한국어 문서와 상세 조회를 제공하고 없는 경로는 404를 반환한다", async () => {
  const { server, url } = await startResumeFixture();
  try {
    const response = await fetch(`${url}/resume?locale=ko-KR`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.locale, "ko-KR");
    const summaries = (await (await fetch(`${url}/resume/details`)).json()).data;
    assert.ok(summaries.length > 0);
    assert.equal("content" in summaries[0], false);
    const detail = await (await fetch(`${url}/resume/details/${summaries[0].slug}`)).json();
    assert.ok(detail.data.content);
    assert.equal((await fetch(`${url}/resume/details/not-found`)).status, 404);
  } finally {
    server.close();
  }
});

test("fixture는 독립 문서 선택·metadata·snapshot 묶음과 명시 key 404를 제공한다", async () => {
  const { server, url } = await startResumeFixture();
  try {
    const read = async (path: string) => (await (await fetch(`${url}${path}`)).json()).data;
    const pe = await read("/resume?locale=ko-KR");
    const fe = await read("/resume?locale=ko-KR&resume=fe");
    assert.equal(pe.key, "pe");
    assert.equal(fe.key, "fe");
    assert.notEqual(pe.documentId, fe.documentId);
    const bundle = await read("/resume/preview?locale=ko-KR&resume=fe");
    assert.deepEqual(bundle.document, fe);
    assert.ok(
      bundle.details.every((detail: { content: unknown }) => typeof detail.content === "string"),
    );
    const slug = bundle.details[0].slug;
    await fetch(
      `${url}/__test__/resume-detail-availability?${new URLSearchParams({ slug, available: "false" })}`,
      { method: "POST" },
    );
    assert.equal((await fetch(`${url}/resume/preview?resume=fe`)).status, 503);
    assert.equal((await fetch(`${url}/resume/details/${slug}`)).status, 404);
    assert.equal((await fetch(`${url}/resume?resume=fe`)).status, 200);
    await fetch(
      `${url}/__test__/resume-detail-availability?${new URLSearchParams({ slug, available: "true" })}`,
      { method: "POST" },
    );
    await fetch(`${url}/__test__/resume-version?resume=fe`, { method: "POST" });
    assert.equal((await read("/resume?resume=fe")).versionName, "v2");
    assert.equal((await read("/resume")).versionName, "v1");
    for (const query of [
      "resume=missing",
      "resume=",
      "resume=private",
      "resume=no-current",
      "resume=pe&locale=en-US",
      "resume=pe&locale=ja-JP",
    ]) {
      assert.equal((await fetch(`${url}/resume?${query}`)).status, 404);
      assert.equal((await fetch(`${url}/resume/preview?${query}`)).status, 404);
    }
  } finally {
    server.close();
  }
});
