import { spawn } from "node:child_process";
import { globSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { killWindowsProcessTree, pnpmCommand } from "../../../scripts/pnpm-process.mjs";
import { startResumeFixture } from "./playwright-resume-fixture.mjs";

const nodeCommand = process.execPath;
const isWindows = process.platform === "win32";
const host = process.env.HOSTNAME ?? "127.0.0.1";
const defaultPort = String(39000 + (process.pid % 10000));
const defaultNextDistDir = `.next-e2e-${process.pid}`;
const defaultNextTsconfigPath = `.next-e2e-tsconfig-${process.pid}.json`;
const useExternalServer = Boolean(process.env.PLAYWRIGHT_BASE_URL);
const port = process.env.PLAYWRIGHT_PORT ?? defaultPort;
const nextDistDir = process.env.NEXT_DIST_DIR ?? defaultNextDistDir;
const nextTsconfigPath = process.env.NEXT_TYPESCRIPT_CONFIG_PATH ?? defaultNextTsconfigPath;
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://${host}:${port}`;
const readyUrl = `${baseURL}/ko-KR`;
const reuseExistingServer = process.env.PLAYWRIGHT_REUSE_EXISTING_SERVER === "1";
const serverEnv = {
  ...process.env,
  AUTH_TRUST_HOST: process.env.AUTH_TRUST_HOST ?? "true",
  AUTH_URL: process.env.AUTH_URL ?? baseURL,
  AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-auth-secret",
  HOSTNAME: host,
  NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET ?? "e2e-auth-secret",
  NEXTAUTH_URL: process.env.NEXTAUTH_URL ?? baseURL,
  NEXT_DIST_DIR: nextDistDir,
  NEXT_TYPESCRIPT_CONFIG_PATH: nextTsconfigPath,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:65535",
  NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "G-E2ETEST",
  NEXT_PUBLIC_GTM_ID: process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-E2ETEST",
  PLAYWRIGHT_BASE_URL: baseURL,
  PLAYWRIGHT_PORT: port,
  PORT: port,
};

const playwrightArgs = process.argv.slice(2);
if (playwrightArgs.length === 0) {
  playwrightArgs.push("test");
}
if (playwrightArgs[0] === "codegen" && playwrightArgs.length === 1) {
  playwrightArgs.push(baseURL);
}

let finalizing = false;
let server;
let playwright;
let fixture;

const cleanupArtifacts = () => {
  if (useExternalServer) return;

  removeArtifact(nextDistDir, true);
  removeArtifact(nextTsconfigPath, false);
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

const finish = code => {
  if (finalizing) return;
  finalizing = true;

  if (playwright?.exitCode === null && !playwright.killed) {
    if (isWindows) killWindowsProcessTree(playwright);
    else playwright.kill("SIGTERM");
  }

  const exit = () => {
    cleanupArtifacts();
    fixture?.close();
    process.exit(code);
  };

  if (server?.exitCode === null && !server.killed) {
    const forceExitTimer = setTimeout(exit, 5_000);
    forceExitTimer.unref();
    server.once("exit", () => {
      clearTimeout(forceExitTimer);
      exit();
    });
    if (isWindows && server.connected) server.send("shutdown");
    else server.kill("SIGTERM");
    return;
  }

  exit();
};

const isServerReady = async () => {
  try {
    const response = await fetch(readyUrl, { redirect: "manual" });
    return response.status >= 200 && response.status < 400;
  } catch {
    return false;
  }
};

const waitForServer = async timeoutMs => {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await isServerReady()) {
      return;
    }

    await new Promise(resolve => setTimeout(resolve, 500));
  }

  throw new Error(`Timed out waiting for Playwright server at ${readyUrl}`);
};

// next dev는 화면을 처음 요청받을 때 컴파일한다. 느린 CI에서는 이 시간이 expect 대기 제한(5초)을 넘기므로
// 테스트 전에 모든 화면을 한 번씩 연다. 동시에 열면 Next가 prerender-manifest.json을 겹쳐 써서 깨뜨리므로
// 하나씩 연다.
const warmUpRoutes = async () => {
  // 동적 구간은 인증 API도 받는 값인 session으로 채운다. 나머지 화면은 404로 응답해도 컴파일이 끝난다.
  const routes = globSync("**/{page.tsx,route.ts}", { cwd: "src/app" }).map(file =>
    `/${dirname(file)}`.replace("[locale]", "ko-KR").replace(/\[[^\]]+\]/g, "session"),
  );

  for (const route of [...routes, "/ko-KR/not-found", "/sitemap.xml", "/robots.txt"]) {
    const response = await fetch(`${baseURL}${route}`);
    await response.arrayBuffer();
  }
};

const run = async () => {
  process.on("SIGINT", () => finish(130));
  process.on("SIGTERM", () => finish(143));

  if (useExternalServer) {
    await waitForServer(120_000);
  } else if (!(reuseExistingServer && (await isServerReady()))) {
    if (serverEnv.NEXT_PUBLIC_API_URL === "http://127.0.0.1:65535") {
      const started = await startResumeFixture();
      fixture = started.server;
      serverEnv.NEXT_PUBLIC_API_URL = started.url;
      serverEnv.PLAYWRIGHT_RESUME_FIXTURE = "1";
    }
    server = spawn(nodeCommand, ["scripts/playwright-web-server.mjs"], {
      env: serverEnv,
      stdio: ["ignore", "inherit", "inherit", ...(isWindows ? ["ipc"] : [])],
    });

    server.on("exit", code => {
      if (!finalizing && code !== 0) {
        finish(code ?? 1);
      }
    });

    await waitForServer(120_000);
    if (process.env.CI) await warmUpRoutes();
  }

  playwright = spawn(...pnpmCommand(["exec", "playwright", ...playwrightArgs]), {
    env: serverEnv,
    stdio: "inherit",
  });

  playwright.on("exit", code => {
    finish(code ?? 1);
  });
};

run().catch(error => {
  console.error(error);
  finish(1);
});
