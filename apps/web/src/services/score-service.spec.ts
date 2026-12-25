import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

const originalFetch = globalThis.fetch;
process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";

const resultId = "5b0e6f0a-3f3c-4c58-9d0e-0a1b2c3d4e02";
const result = {
  id: resultId,
  score: 42,
  gameType: "ARCADE_BASKETBALL",
  createdAt: "2026-01-15T03:00:00.000Z",
  user: { displayName: "Fixture Player" },
};

const respondWith = (status: number | "network") => {
  globalThis.fetch = async input => {
    if (String(input).endsWith("/client-errors")) return new Response(null, { status: 202 });
    if (status === "network") throw new TypeError("fetch failed");
    if (status === 200) return Response.json({ success: true, data: result });
    return Response.json({ message: "Unavailable" }, { status });
  };
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("게임 결과 조회는 없는 결과와 잠시 조회할 수 없는 상태를 구분한다", async () => {
  const { getGameResult } = await import("./score-service");

  respondWith(200);
  assert.deepEqual(await getGameResult(resultId), { status: "found", result });

  respondWith(404);
  assert.deepEqual(await getGameResult(resultId), { status: "notFound" });

  for (const status of [530, "network"] as const) {
    respondWith(status);
    assert.deepEqual(await getGameResult(resultId), { status: "unavailable" });
  }
});

test("UUID가 아닌 결과 ID는 API를 호출하지 않고 없는 결과로 본다", async () => {
  const { getGameResult } = await import("./score-service");
  globalThis.fetch = async () => {
    throw new Error("API를 호출하면 안 된다");
  };

  assert.deepEqual(await getGameResult("not-a-uuid"), { status: "notFound" });
});

test("복구 대상이 아닌 게임 결과 API 오류는 그대로 전달한다", async () => {
  const { getGameResult } = await import("./score-service");
  const { ApiError } = await import("@/lib/api-client");

  respondWith(503);
  await assert.rejects(
    getGameResult(resultId),
    error => error instanceof ApiError && error.status === 503,
  );
});
