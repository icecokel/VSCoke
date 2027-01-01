import { spawnSync } from "node:child_process";
import { win32 } from "node:path";
import process from "node:process";

/**
 * spawn 계열 함수에 펼쳐 넘길 pnpm 실행 파일과 인자를 만든다.
 *
 * 윈도우의 pnpm은 배치 파일(pnpm.cmd)이라 Node가 셸 없이 실행하지 못한다(EINVAL, ENOENT). 셸을 거치면 인자를
 * 따로 이스케이프해야 하므로, pnpm이 스크립트에 넘겨주는 npm_execpath의 본체를 Node로 직접 실행한다.
 */
export const pnpmCommand = (args, { platform = process.platform, env = process.env } = {}) => {
  if (platform !== "win32") return ["pnpm", args];

  const pnpmPath = env.npm_execpath ?? "";
  if (!/^pnpm\.[cm]?js$/.test(win32.basename(pnpmPath))) {
    throw new Error("윈도우에서는 이 스크립트를 package.json의 pnpm 명령으로 실행해야 합니다.");
  }
  return [process.execPath, [pnpmPath, ...args]];
};

/**
 * 윈도우에는 프로세스 그룹 신호가 없어 부모만 끝내면 Next와 API 서버가 남는다. 하위 프로세스까지 함께 끝낸다.
 */
export const killWindowsProcessTree = child => {
  spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
};
