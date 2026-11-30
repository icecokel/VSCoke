import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "@/lib/api-client";
import { resolveBeatJevErrorMessage, type BeatJevErrorMessageKey } from "./beat-jev-error";

const t = (key: BeatJevErrorMessageKey): string => `t:${key}`;

test("API 오류는 서버의 한국어 메시지 대신 상태 코드별 로케일 문구를 반환한다", () => {
  const cases: [number, string, BeatJevErrorMessageKey][] = [
    [400, "허용되지 않은 행동입니다.", "invalidAction"],
    [404, "게임을 찾을 수 없습니다.", "gameNotFound"],
    [409, "현재는 JEV의 차례입니다.", "stateConflict"],
    [429, "JEV 게임 요청은 IP당 1시간에 240회까지 사용할 수 있습니다.", "rateLimited"],
    [502, "JEV API가 요청을 처리하지 못했습니다.", "jevUnavailable"],
    [503, "JEV API에 연결할 수 없습니다.", "jevUnavailable"],
    [500, "서버 오류", "requestFailed"],
  ];

  for (const [status, serverMessage, key] of cases) {
    assert.equal(resolveBeatJevErrorMessage(new ApiError(status, serverMessage), t), `t:${key}`);
  }
});

test("네트워크 오류와 알 수 없는 값은 기본 실패 문구를 반환한다", () => {
  assert.equal(resolveBeatJevErrorMessage(new Error("Failed to fetch"), t), "t:requestFailed");
  assert.equal(resolveBeatJevErrorMessage("오류", t), "t:requestFailed");
  assert.equal(resolveBeatJevErrorMessage(undefined, t), "t:requestFailed");
});
