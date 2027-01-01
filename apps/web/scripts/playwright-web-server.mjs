import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { killWindowsProcessTree, pnpmCommand } from "../../../scripts/pnpm-process.mjs";

const host = process.env.HOSTNAME ?? "127.0.0.1";
const port = process.env.PLAYWRIGHT_PORT ?? String(39000 + (process.pid % 10000));
const nextDistDir = process.env.NEXT_DIST_DIR ?? `.next-e2e-${process.pid}`;
const nextTsconfigPath =
  process.env.NEXT_TYPESCRIPT_CONFIG_PATH ?? `.next-e2e-tsconfig-${process.pid}.json`;

const rootTsconfigPath = path.resolve("tsconfig.json");
const resolvedNextTsconfigPath = path.resolve(nextTsconfigPath);
const resolvedNextDistDir = path.resolve(nextDistDir);
const nextEnvPath = path.resolve("next-env.d.ts");
// E2E Next 서버가 일반 웹 typecheck의 증분 캐시를 덮어쓰지 않도록 분리한다.
const e2eTsBuildInfoPath = path.join(resolvedNextDistDir, "tsconfig.tsbuildinfo");
const e2eNextEnvRouteReferencePattern =
  /^\/\/\/ <reference path="\.\/\.next-e2e[^"\n]*\/types\/routes\.d\.ts" \/>\r?\n/gm;
const rawTsconfig = JSON.parse(readFileSync(rootTsconfigPath, "utf8"));
const sanitizedTsconfig = {
  ...rawTsconfig,
  compilerOptions: {
    ...rawTsconfig.compilerOptions,
    tsBuildInfoFile: e2eTsBuildInfoPath,
  },
  include: Array.isArray(rawTsconfig.include)
    ? rawTsconfig.include.filter(
        entry => typeof entry !== "string" || !entry.startsWith(".next-e2e"),
      )
    : rawTsconfig.include,
  exclude: Array.isArray(rawTsconfig.exclude)
    ? rawTsconfig.exclude.filter(
        entry => typeof entry !== "string" || !entry.startsWith(".next-e2e"),
      )
    : rawTsconfig.exclude,
};

const removeE2eNextEnvRouteReferences = () => {
  if (!existsSync(nextEnvPath)) return;

  const nextEnv = readFileSync(nextEnvPath, "utf8");
  const sanitizedNextEnv = nextEnv.replace(e2eNextEnvRouteReferencePattern, "");

  if (nextEnv !== sanitizedNextEnv) {
    writeFileSync(nextEnvPath, sanitizedNextEnv);
  }
};

removeE2eNextEnvRouteReferences();
mkdirSync(path.dirname(resolvedNextTsconfigPath), { recursive: true });
writeFileSync(resolvedNextTsconfigPath, `${JSON.stringify(sanitizedTsconfig, null, 2)}\n`);

const serverEnv = {
  ...process.env,
  AUTH_TRUST_HOST: process.env.AUTH_TRUST_HOST ?? "true",
  AUTH_URL: process.env.AUTH_URL ?? `http://${host}:${port}`,
  AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-auth-secret",
  HOSTNAME: host,
  NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET ?? "e2e-auth-secret",
  NEXTAUTH_URL: process.env.NEXTAUTH_URL ?? `http://${host}:${port}`,
  NEXT_DIST_DIR: nextDistDir,
  NEXT_TYPESCRIPT_CONFIG_PATH: nextTsconfigPath,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:65535",
  PLAYWRIGHT_PORT: port,
  PORT: port,
};

const server = spawn(...pnpmCommand(["exec", "next", "dev", "--hostname", host, "--port", port]), {
  detached: process.platform !== "win32",
  stdio: ["ignore", "pipe", "pipe"],
  env: serverEnv,
});

server.stdout.on("data", chunk => {
  process.stdout.write(chunk);
});

server.stderr.on("data", chunk => {
  process.stderr.write(chunk);
});

const shutdown = () => {
  if (server.killed) {
    return;
  }

  if (process.platform === "win32") {
    killWindowsProcessTree(server);
    return;
  }

  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {
    server.kill("SIGTERM");
  }
};

const removeArtifact = (artifactPath, recursive) => {
  try {
    rmSync(artifactPath, {
      force: true,
      maxRetries: 5,
      recursive,
      retryDelay: 100,
    });
  } catch (error) {
    console.warn(`Failed to remove Playwright artifact ${artifactPath}:`, error);
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
// 윈도우의 kill은 신호를 전달하지 않고 바로 끝내므로, 러너가 IPC로 종료를 요청해야 산출물을 정리할 수 있다.
process.on("message", message => {
  if (message === "shutdown") shutdown();
});

server.on("exit", code => {
  removeE2eNextEnvRouteReferences();
  removeArtifact(resolvedNextDistDir, true);
  removeArtifact(resolvedNextTsconfigPath, false);
  process.exit(code ?? 0);
});
