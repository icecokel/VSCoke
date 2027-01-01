import { randomBytes } from "node:crypto";
import { seedSyntheticResumes } from "./playwright-synthetic-resume.mjs";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { killWindowsProcessTree, pnpmCommand } from "../../../scripts/pnpm-process.mjs";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = resolve(webRoot, "../..");
const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();

if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required for integrated web E2E");
}

const parsedDatabaseUrl = new URL(testDatabaseUrl);
const databaseName = decodeURIComponent(parsedDatabaseUrl.pathname.replace(/^\/+|\/+$/g, ""));

if (!databaseName.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL database name must end in _test");
}

const apiPort = String(46000 + (process.pid % 1000));
const webPort = String(47000 + (process.pid % 1000));
const apiUrl = `http://127.0.0.1:${apiPort}`;
const webUrl = `http://127.0.0.1:${webPort}`;
const requestedPlaywrightArgs = process.argv.slice(2);
const playwrightArgs =
  requestedPlaywrightArgs.length === 0
    ? [
        "test",
        "tests/e2e/hobby-espresso.spec.ts",
        "tests/e2e/hobby-recipes.spec.ts",
        "--project=chromium",
      ]
    : requestedPlaywrightArgs[0] === "test"
      ? requestedPlaywrightArgs
      : ["test", ...requestedPlaywrightArgs];
const seedEnv = {
  ...process.env,
  TEST_DATABASE_URL: testDatabaseUrl,
};
delete seedEnv.DB_DATABASE;

const careerWriteKey = randomBytes(32).toString("hex");
const apiEnv = {
  ...process.env,
  CAREER_DATA_WRITE_KEY: careerWriteKey,
  CORS_ORIGINS: webUrl,
  DB_DATABASE: databaseName,
  DB_HOST: parsedDatabaseUrl.hostname,
  DB_PASSWORD: decodeURIComponent(parsedDatabaseUrl.password),
  DB_PORT: parsedDatabaseUrl.port || "5432",
  DB_SYNCHRONIZE: "false",
  DB_USERNAME: decodeURIComponent(parsedDatabaseUrl.username),
  NEXT_PUBLIC_API_URL: apiUrl,
  NODE_ENV: "test",
  PLAYWRIGHT_PORT: webPort,
  PORT: apiPort,
  TEST_DATABASE_URL: testDatabaseUrl,
};

const playwrightEnv = {
  ...process.env,
  NEXT_PUBLIC_API_URL: apiUrl,
  PLAYWRIGHT_PORT: webPort,
};

delete playwrightEnv.CAREER_DATA_WRITE_KEY;

for (const name of Object.keys(playwrightEnv)) {
  if (isDatabaseEnvironmentName(name)) {
    delete playwrightEnv[name];
  }
}

const runCommand = ([command, args], options = {}) =>
  new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      cwd: repositoryRoot,
      env: apiEnv,
      stdio: "inherit",
      ...options,
    });

    child.once("error", reject);
    child.once("exit", code => {
      if (code === 0) {
        resolvePromise();
        return;
      }

      reject(new Error(`${command} ${args.join(" ")} exited with code ${code ?? 1}`));
    });
  });

const waitForApi = async () => {
  const startedAt = Date.now();

  while (Date.now() - startedAt < 120_000) {
    try {
      const response = await fetch(`${apiUrl}/health`);
      if (response.ok) return;
    } catch {}

    await new Promise(resolvePromise => setTimeout(resolvePromise, 500));
  }

  throw new Error(`Timed out waiting for integrated API at ${apiUrl}`);
};

const stopProcessGroup = child => {
  if (!child || child.exitCode !== null) return;

  if (process.platform === "win32") {
    killWindowsProcessTree(child);
    return;
  }

  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
};

let apiProcess;

try {
  await runCommand(pnpmCommand(["--filter", "@vscoke/api", "migration:run:test"]), {
    env: seedEnv,
  });
  await runCommand(pnpmCommand(["--filter", "@vscoke/api", "e2e:seed:hobby"]), {
    env: seedEnv,
  });

  apiProcess = spawn(...pnpmCommand(["--filter", "@vscoke/api", "start"]), {
    cwd: repositoryRoot,
    detached: process.platform !== "win32",
    env: apiEnv,
    stdio: "inherit",
  });

  await waitForApi();
  await seedSyntheticResumes(apiUrl, careerWriteKey, testDatabaseUrl);
  await runCommand([process.execPath, ["scripts/playwright-runner.mjs", ...playwrightArgs]], {
    cwd: webRoot,
    env: playwrightEnv,
  });
} finally {
  stopProcessGroup(apiProcess);
}

function isDatabaseEnvironmentName(name) {
  return (
    name === "TEST_DATABASE_URL" ||
    name === "DATABASE_URL" ||
    name === "DB_URL" ||
    name === "PGDATABASE" ||
    name === "PGHOST" ||
    name === "PGPASSWORD" ||
    name === "PGPORT" ||
    name === "PGUSER" ||
    name.startsWith("DB_")
  );
}
