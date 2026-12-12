import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

test("PR 디자인 검사는 이름 변경과 기존 오류를 허용하고 새 오류만 차단한다", t => {
  const output = join(root, "output");
  mkdirSync(output, { recursive: true });
  const cwd = mkdtempSync(join(output, "design-pr-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  const git = (...args: string[]) => execFileSync("git", args, { cwd });
  const check = (ref = "HEAD") =>
    spawnSync(process.execPath, [join(root, "scripts/check-design-pr.mjs"), ref], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, PATH: `${root}/node_modules/.bin:${process.env.PATH}` },
    });
  const src = join(cwd, "apps/web/src");
  const write = (file: string, text: string) => writeFileSync(join(src, file), text);
  mkdirSync(join(src, "ui"), { recursive: true });
  write("ui/button.tsx", "export const Button = () => <button />;");
  write("tokens.css", "@theme { --color-brand: #4ecdc4; }");
  const original = ["<button />", "<p>One</p>", "<p>Two</p>", "<p>Three</p>", "<button />"];
  const render = (lines: string[]) => ["export const Page = () => <>", ...lines, "</>;"].join("\n");
  write("page.tsx", render(original));
  git("init", "-q");
  git("add", "apps");
  git(
    "-c",
    "user.email=test@example.org",
    "-c",
    "user.name=Test",
    "commit",
    "--no-gpg-sign",
    "-qm",
    "test:비교 기준 생성",
  );

  // 첫 도입 시에는 기준 커밋에 설정 파일이 없다.
  writeFileSync(
    join(cwd, "designsnitch.config.json"),
    JSON.stringify({
      tokens: "apps/web/src/tokens.css",
      components: { path: "apps/web/src/ui", replaces: { button: "Button" } },
    }),
  );
  git("mv", "apps/web/src/page.tsx", "apps/web/src/renamed.tsx");
  write("renamed.tsx", render(["<br />", ...original]));
  write("new.css", ".example { color: #123456; }");
  const unchanged = check();
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.match(unchanged.stdout, /신규 오류 0건, 현재 경고 1건/);

  write("renamed.tsx", render(["<Button />", ...original.slice(1), "<button />"]));
  write("new.css", ".example { color: #4ecdc4; }");
  const changed = check();
  assert.equal(changed.status, 1, changed.stderr);
  assert.match(changed.stdout, /신규 오류 2건/);
  assert.match(changed.stderr, /renamed.tsx:7:.*use-ds-component/);
  assert.match(changed.stderr, /new.css:1:.*color-use-token/);

  write("tokens.css", "body {}");
  assert.equal(check().status, 2);
  assert.equal(check("invalid-base").status, 2);
  assert.deepEqual(readdirSync(join(cwd, "output")), []);
});
