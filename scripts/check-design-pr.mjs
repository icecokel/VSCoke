import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";

const source = "apps/web/src";
const config = "designsnitch.config.json";
const maxBuffer = 32 * 1024 * 1024;

const check = cwd => {
  const result = spawnSync("designsnitch", ["check", source, "--format", "json"], {
    cwd,
    encoding: "utf8",
    maxBuffer,
  });
  // CLI는 정상적으로 검사했어도 기존 오류가 있으면 1을 반환한다.
  if (result.error) throw result.error;
  if (result.status !== 0 && result.status !== 1) {
    throw new Error(result.stderr || "designsnitch 실행 실패");
  }
  const { problems, violations, summary } = JSON.parse(result.stdout);
  if (problems.length) throw new Error(problems.join("\n"));
  if (!summary.files) throw new Error("검사할 웹 소스가 없습니다.");
  const errors = violations.filter(item => item.severity === "error");
  if (errors.length !== summary.errors || result.status !== Number(errors.length > 0)) {
    throw new Error("designsnitch 검사 결과와 종료 코드가 일치하지 않습니다.");
  }
  return { errors, warnings: summary.warnings };
};

const getRenames = base => {
  const fields = execFileSync(
    "git",
    ["diff", "--name-status", "-z", "--find-renames", "--diff-filter=R", base, "--", source],
    { encoding: "utf8" },
  ).split("\0");
  const renames = new Map();
  for (let i = 0; i + 2 < fields.length; i += 3) renames.set(fields[i + 2], fields[i + 1]);
  return renames;
};

// 줄이 밀려도 기존 오류를 인정하되, 다른 변경 구간에서 지운 오류로 새 오류를 상쇄하지 않는다.
const findNewErrors = (before, after, oldFile, newFile) => {
  if (!before.length) return after;
  const diff = spawnSync(
    "git",
    ["diff", "--no-index", "--no-color", "--unified=0", "--", oldFile, newFile],
    { encoding: "utf8", maxBuffer },
  );
  if (diff.error) throw diff.error;
  if (diff.status !== 0 && diff.status !== 1) throw new Error(diff.stderr || "소스 비교 실패");

  const ranges = [...diff.stdout.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)];
  const key = ({ line, rule, found }, isCurrent) => {
    let offset = 0;
    for (const [, oldStart, oldCount = "1", newStart, newCount = "1"] of ranges) {
      const count = Number(isCurrent ? newCount : oldCount);
      const start = Number(isCurrent ? newStart : oldStart) + Number(count === 0);
      if (line < start) break;
      if (line < start + count) return JSON.stringify([rule, found, "change", oldStart, newStart]);
      offset += Number(newCount) - Number(oldCount);
    }
    return JSON.stringify([rule, found, isCurrent ? line - offset : line]);
  };

  const remaining = new Map();
  for (const error of before) {
    const id = key(error, false);
    remaining.set(id, (remaining.get(id) ?? 0) + 1);
  }
  return after.filter(error => {
    const id = key(error, true);
    const count = remaining.get(id);
    if (!count) return true;
    remaining.set(id, count - 1);
    return false;
  });
};

const compare = base => {
  const revision = execFileSync(
    "git",
    ["rev-parse", "--verify", "--end-of-options", base + "^{commit}"],
    {
      encoding: "utf8",
    },
  ).trim();
  mkdirSync("output", { recursive: true });
  const snapshot = mkdtempSync("output/design-base-");
  try {
    // 처음 도입하는 PR에서도 양쪽 소스에 동일한 검사 설정을 사용한다.
    const archive = execFileSync("git", ["archive", revision, "--", source], { maxBuffer });
    execFileSync("tar", ["-xf", "-", "-C", snapshot], { input: archive });
    copyFileSync(config, join(snapshot, config));
    const before = check(snapshot);
    const current = check(".");
    const renames = getRenames(revision);
    const byFile = Object.groupBy(before.errors, error => error.file);
    const added = [];
    for (const [file, errors] of Object.entries(
      Object.groupBy(current.errors, error => error.file),
    )) {
      const previous = renames.get(file) ?? file;
      added.push(...findNewErrors(byFile[previous] ?? [], errors, join(snapshot, previous), file));
    }
    process.stdout.write(
      `designsnitch: 기준 오류 ${before.errors.length}건, 현재 오류 ${current.errors.length}건, 신규 오류 ${added.length}건, 현재 경고 ${current.warnings}건\n`,
    );
    for (const { file, line, column, rule, message } of added) {
      process.stderr.write(`${file}:${line}:${column} [${rule}] ${message}\n`);
    }
    if (added.length) process.exitCode = 1;
  } finally {
    rmSync(snapshot, { recursive: true, force: true });
  }
};

try {
  if (!process.argv[2]) throw new Error("비교할 기준 커밋을 지정하세요.");
  compare(process.argv[2]);
} catch (error) {
  process.stderr.write(`designsnitch 검사 실패: ${error.message}\n`);
  process.exitCode = 2;
}
