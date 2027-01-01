import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { test } from "node:test";
import { killWindowsProcessTree, pnpmCommand } from "./pnpm-process.mjs";

const args = ["--filter", "@vscoke/web", "exec", "tsx", "공백이 있는 인자"];

test("macOS와 리눅스에서는 PATH의 pnpm을 그대로 실행한다", () => {
  for (const platform of ["darwin", "linux"] as const) {
    assert.deepEqual(
      pnpmCommand(args, { platform, env: { npm_execpath: "/opt/pnpm/bin/pnpm.cjs" } }),
      ["pnpm", args],
    );
  }
});

test("윈도우에서는 스크립트를 실행한 pnpm 본체를 Node로 실행한다", () => {
  for (const pnpmPath of ["C:\\corepack\\pnpm\\9.12.0\\bin\\pnpm.cjs", "C:/pnpm/bin/pnpm.mjs"]) {
    assert.deepEqual(pnpmCommand(args, { platform: "win32", env: { npm_execpath: pnpmPath } }), [
      process.execPath,
      [pnpmPath, ...args],
    ]);
  }
});

test("윈도우에서 pnpm 본체를 알 수 없으면 실행 방법을 알린다", () => {
  for (const env of [{}, { npm_execpath: "C:\\node\\node_modules\\npm\\bin\\npm-cli.js" }]) {
    assert.throws(() => pnpmCommand(args, { platform: "win32", env }), /pnpm 명령으로 실행/);
  }
});

test("현재 운영체제에서 pnpm을 실행할 수 있다", () => {
  assert.match(execFileSync(...pnpmCommand(["--version"]), { encoding: "utf8" }), /^\d+\.\d+\.\d+/);
});

test(
  "윈도우에서 하위 프로세스까지 함께 끝낸다",
  { skip: process.platform !== "win32" && "윈도우 전용 동작" },
  async () => {
    const idle = "setInterval(() => {}, 1000)";
    const parent = spawn(
      process.execPath,
      [
        "-e",
        `const child = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(idle)}]);
        console.log(child.pid);
        ${idle};`,
      ],
      { stdio: ["ignore", "pipe", "inherit"] },
    );
    const [output] = (await once(parent.stdout, "data")) as [Buffer];
    const childPid = Number(output.toString());
    const exited = once(parent, "exit");

    killWindowsProcessTree(parent);
    await exited;

    assert.throws(() => process.kill(childPid, 0), { code: "ESRCH" });
  },
);
