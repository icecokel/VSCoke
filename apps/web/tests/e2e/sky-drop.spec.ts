import { expect, test, type Page } from "@playwright/test";
import ko from "../../messages/ko-KR.json";
import en from "../../messages/en-US.json";
import ja from "../../messages/ja-JP.json";
import { formatMessage, gotoWithRetry } from "./test-helpers";

const path = "/ko-KR/game/sky-drop";
const game = ko.Game;
let pageErrors: string[];

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: true });
test.beforeEach(async ({ page }) => {
  pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.route("**/game/ranking*", route => route.fulfill({ json: [] }));
  await page.route("**/api/auth/session", route => route.fulfill({ json: null }));
  await page.clock.install({ time: new Date("2026-09-08T12:00:00Z") });
  await page.addInitScript(() => {
    Math.random = () => 0.5;
    HTMLCanvasElement.prototype.getContext = () => {
      document.documentElement.dataset.canvasAttempts = "1";
      throw new Error("Sky Drop must not use Canvas or WebGL");
    };
  });
});
test.afterEach(async ({ page }) => {
  expect(pageErrors).toEqual([]);
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-canvas-attempts", "1");
});

const freeze = async (page: Page) => {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
};
const start = async (page: Page) => {
  await gotoWithRetry(page, path);
  await expect(page.getByTestId("game-start-button")).toBeEnabled();
  await freeze(page);
  await page.getByTestId("game-start-button").click();
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
  await expect(page.getByTestId("sky-drop-block")).toHaveCount(9);
};
const counts = (page: Page) =>
  page
    .locator("[data-count]")
    .evaluateAll(elements => elements.map(el => Number(el.getAttribute("data-count"))));

test("내부 탭으로 이동한 게임은 돌아오면 일시정지된 상태로 유지된다", async ({ page }) => {
  await gotoWithRetry(page, "/ko-KR/game");
  await start(page);
  await page.clock.runFor(1000);
  await page.keyboard.press("q");
  const before = await counts(page);
  await page
    .getByTestId("history-tab-rail")
    .getByRole("button", { name: ko.home.cards.gameTitle })
    .first()
    .click();
  await expect(page).toHaveURL(/\/game$/);
  await page.clock.runFor(10000);
  await page
    .getByTestId("history-tab-rail")
    .getByRole("button", { name: game.skyDrop.title })
    .first()
    .click();
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
  expect(await counts(page)).toEqual(before);
  await expect(page.getByTestId("sky-drop-time")).toHaveText("00:01");
  await page.getByRole("button", { name: game.skyDrop.resume, exact: true }).click();
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
});

test("다른 탭에서 돌아온 판은 지난 효과음을 다시 울리지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = async () => {
      const { dataset } = document.documentElement;
      dataset.plays = String(Number(dataset.plays ?? 0) + 1);
    };
  });
  await gotoWithRetry(page, "/ko-KR/game");
  await start(page);
  await page.keyboard.press("q");
  await page.keyboard.press("Escape");
  const plays = await page.locator("html").getAttribute("data-plays");
  expect(Number(plays)).toBeGreaterThan(0);
  const tabs = page.getByTestId("history-tab-rail");
  await tabs.getByRole("button", { name: ko.home.cards.gameTitle }).first().click();
  await expect(page).toHaveURL(/\/game$/);
  await tabs.getByRole("button", { name: game.skyDrop.title }).first().click();
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-plays", plays!);
});

// 실제 DOM에 보이는 색을 이용해서 3개를 맞춘다. 런타임 상태·점수·판정은 조작하지 않는다.
const matchThree = async (page: Page) => {
  const board = await page.getByTestId("sky-drop-block").evaluateAll(elements => {
    const columns: number[][] = [[], [], []];
    for (const element of elements)
      columns[Number(element.getAttribute("data-column"))][
        Number(element.getAttribute("data-row"))
      ] = Number(element.getAttribute("data-color"));
    return columns;
  });
  const queue: { board: number[][]; moves: [number, number][] }[] = [{ board, moves: [] }];
  const seen = new Set([JSON.stringify(board)]);
  let solution: [number, number][] | undefined;
  for (let i = 0; i < queue.length && i < 30000 && !solution; i++) {
    const entry = queue[i];
    if (entry.moves.length >= 8) continue;
    for (let from = 0; from < 3 && !solution; from++) {
      for (let to = 0; to < 3 && !solution; to++) {
        if (from === to || !entry.board[from].length) continue;
        const next = entry.board.map(column => [...column]);
        next[to].push(next[from].pop()!);
        const moves: [number, number][] = [...entry.moves, [from, to]];
        const tail = next[to].slice(-3);
        if (tail.length === 3 && tail.every(color => color === tail[0])) solution = moves;
        else {
          const key = JSON.stringify(next);
          if (!seen.has(key)) {
            seen.add(key);
            queue.push({ board: next, moves });
          }
        }
      }
    }
  }
  expect(solution).toBeDefined();
  for (const [from, to] of solution!) {
    await page.getByTestId(`sky-drop-column-${from}`).click();
    await page.getByTestId(`sky-drop-column-${to}`).click();
  }
  await expect(page.getByTestId("sky-drop-score")).toHaveText("100");
};

test("DOM 보드가 Canvas 없이 시작하고 QWE·취소·키 반복 방지가 동작한다", async ({ page }) => {
  await start(page);
  await page.keyboard.down("q");
  await expect(page.getByTestId("sky-drop-column-0")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.down("q");
  await expect(page.getByTestId("sky-drop-column-0")).toHaveAttribute("data-count", "2");
  await page.keyboard.up("q");
  await page.keyboard.press("w");
  expect(await counts(page)).toEqual([2, 4, 3]);
  await page.keyboard.press("e");
  await page.keyboard.press("e");
  expect(await counts(page)).toEqual([2, 4, 3]);
  await expect(page.locator('[data-held="true"]')).toHaveCount(0);
});

test("게임 바깥을 누른 뒤에도 조작 키가 듣고 열린 메뉴의 키는 가로채지 않는다", async ({
  page,
}) => {
  await start(page);
  const frame = (await page.getByTestId("sky-drop-game").boundingBox())!;
  await page.mouse.click(frame.x + frame.width + 80, frame.y + frame.height / 2);
  await expect(page.locator("body")).toBeFocused();
  await page.keyboard.press("q");
  await page.keyboard.press("w");
  expect(await counts(page)).toEqual([2, 4, 3]);

  await page.getByRole("button", { name: ko.menu.language, exact: true }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("q");
  expect(await counts(page)).toEqual([2, 4, 3]);
  await expect(page.locator('[data-held="true"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");

  await page.mouse.click(frame.x + frame.width + 80, frame.y + frame.height / 2);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
});

test("새 줄과 맞닿은 블록이 놀라고 일시정지 후 표정이 돌아온다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await start(page);
  const blocks = page.getByTestId("sky-drop-block");
  const surprised = blocks.and(page.locator('[data-expression="surprised"]'));
  const glancing = blocks.and(page.locator('[data-glancing="true"]'));
  // 평소 표정(눈·입) 애니메이션의 재생 상태. 블록 등장·놀람 애니메이션은 제외한다.
  const animationStates = () =>
    page.getByTestId("sky-drop-board").evaluate(board =>
      board
        .getAnimations({ subtree: true })
        .filter(
          animation =>
            animation instanceof CSSAnimation && /glance|smile|yawn/.test(animation.animationName),
        )
        .map(animation => animation.playState),
    );

  // 평소 표정은 한 번에 한 블록만 짓는다.
  await expect(glancing).toHaveCount(1);
  await expect.poll(animationStates).toContain("running");
  expect((await animationStates()).length).toBeLessThanOrEqual(3);
  await expect(surprised).toHaveCount(0);
  await page.clock.runFor(3100);
  await expect(surprised).toHaveCount(3);
  await expect(surprised.and(page.locator('[data-row="1"]'))).toHaveCount(3);

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
  await expect.poll(animationStates).not.toContain("running");
  await page.clock.runFor(10000);
  await expect(surprised).toHaveCount(3);
  await page.keyboard.press("Escape");
  await page.clock.runFor(700);
  await expect(surprised).toHaveCount(0);
  // 다음 차례(5초)로 넘어가면 다른 블록이 표정을 짓기 시작한다.
  await page.clock.runFor(1500);
  await expect(glancing).toHaveCount(1);
  await expect.poll(animationStates).toContain("running");
});

test("동작 줄이기에서도 바로 아래에 놓인 블록에 표정으로 반응한다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page);
  await page.keyboard.press("q");
  await page.keyboard.press("w");
  expect(await counts(page)).toEqual([2, 4, 3]);
  const surprised = page
    .getByTestId("sky-drop-block")
    .and(page.locator('[data-expression="surprised"]'));
  await expect(surprised).toHaveCount(1);
  await expect(surprised).toHaveAttribute("data-column", "1");
  await expect(surprised).toHaveAttribute("data-row", "2");
  expect(
    await page
      .getByTestId("sky-drop-board")
      .evaluate(
        board =>
          board
            .getAnimations({ subtree: true })
            .filter(animation => animation instanceof CSSAnimation).length,
      ),
  ).toBe(0);
});

test("실제 DOM 블록을 매칭하고 게임 오버·결과·재시작까지 완주한다", async ({ page }) => {
  await start(page);
  await matchThree(page);
  await page.clock.runFor(35000);
  await expect(page.getByTestId("sky-drop-result")).toBeVisible();
  await expect(page.getByTestId("sky-drop-final-score")).toHaveText("100");
  await page.getByTestId("sky-drop-share").click();
  await expect(page.getByRole("alertdialog")).toContainText(game.skyDrop.loginDescription);
  await page.getByRole("button", { name: game.skyDrop.cancel, exact: true }).click();
  await page.getByTestId("sky-drop-restart").click();
  await expect(page.getByTestId("sky-drop-score")).toHaveText("0");
  expect(await counts(page)).toEqual([3, 3, 3]);
});

test("일시정지·재개는 시간과 생성을 보존하고 나가기는 타이머를 정리한다", async ({ page }) => {
  await start(page);
  await page.clock.runFor(1000);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
  await expect(page.getByRole("button", { name: game.skyDrop.resume, exact: true })).toBeFocused();
  await page.clock.runFor(60000);
  await page.keyboard.press("q");
  expect(await counts(page)).toEqual([3, 3, 3]);
  await expect(page.getByTestId("sky-drop-time")).toHaveText("00:01");
  await page.keyboard.press("Escape");
  await page.clock.runFor(2200);
  expect(await counts(page)).toEqual([4, 4, 4]);
  await page.getByRole("button", { name: game.skyDrop.pause, exact: true }).click();
  await page.getByRole("button", { name: game.exit, exact: true }).click();
  await expect(page).toHaveURL(/\/ko-KR\/game$/);
  await page.clock.runFor(60000);
  await expect(page.getByTestId("sky-drop-game")).toHaveCount(0);
});

test("탭이 숨겨지면 자동으로 멈추고 돌아와도 명시적으로 재개한다", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
  await page.clock.runFor(120000);
  expect(await counts(page)).toEqual([3, 3, 3]);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
  await page.getByRole("button", { name: game.skyDrop.resume, exact: true }).click();
  await page.clock.runFor(3100);
  expect(await counts(page)).toEqual([4, 4, 4]);
});

test("창이 포커스를 잃으면 탭이 보이는 채여도 멈춘다", async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByTestId("sky-drop-paused")).toBeVisible();
  await page.clock.runFor(120000);
  expect(await counts(page)).toEqual([3, 3, 3]);
});

test("로그인하지 않고 돌아오면 남아 있던 공유 예약을 지운다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("pendingShare", "true");
    localStorage.setItem(
      "pendingScore",
      JSON.stringify({ gameName: "sky-drop", score: 1200, timestamp: Date.now(), playTime: 42 }),
    );
  });
  await gotoWithRetry(page, path);
  await expect(page.getByTestId("sky-drop-submit")).toHaveText(game.loginAndSubmit);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("pendingShare"))).toBeNull();
  await expect(page.getByTestId("sky-drop-final-score")).toHaveText("1,200");
});

test("로그인 복귀의 기존 pendingScore가 시작 화면 뒤에 숨지 않고 재시작 시 비워진다", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "pendingScore",
      JSON.stringify({
        gameName: "sky-drop",
        score: 1200,
        timestamp: Date.now(),
        playTime: 42,
        requiresManualLogin: true,
      }),
    ),
  );
  await gotoWithRetry(page, path);
  await expect(page.getByTestId("sky-drop-final-score")).toHaveText("1,200");
  await expect(page.getByTestId("game-start-button")).toHaveCount(0);
  await page.getByTestId("sky-drop-restart").click();
  await expect(page.getByTestId("sky-drop-score")).toHaveText("0");
  expect(await page.evaluate(() => localStorage.getItem("pendingScore"))).toBeNull();
});

const openLoginRequiredResult = async (page: Page) => {
  await page.route("**/api/auth/providers", route =>
    route.fulfill({ json: { google: { id: "google", name: "Google", type: "oidc" } } }),
  );
  await page.route("**/api/auth/csrf", route =>
    route.fulfill({ json: { csrfToken: "test-csrf-token" } }),
  );
  await page.addInitScript(() =>
    localStorage.setItem(
      "pendingScore",
      JSON.stringify({
        gameName: "sky-drop",
        score: 1200,
        timestamp: Date.now(),
        playTime: 42,
        requiresManualLogin: true,
      }),
    ),
  );
  await gotoWithRetry(page, path);
  const submit = page.getByTestId("sky-drop-submit");
  await expect(submit).toHaveText(game.loginAndSubmit);
  await expect(submit).toBeEnabled();
  return submit;
};

test("로그인 화면에서 뒤로 돌아오면 기록 중 상태를 풀고 다시 로그인할 수 있다", async ({
  page,
}) => {
  // Playwright는 bfcache를 끄므로 로그인 이동 요청을 붙잡아 둔 채 복원 이벤트만 재현한다.
  let signInRequests = 0;
  await page.route("**/api/auth/signin/google*", () => {
    signInRequests += 1;
  });
  const submit = await openLoginRequiredResult(page);
  await submit.click();
  await expect(submit).toHaveText(game.submitting);
  await expect.poll(() => signInRequests).toBe(1);
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
  );
  await expect(submit).toHaveText(game.loginAndSubmit);
  await expect(submit).toBeEnabled();
  await expect(page.getByTestId("sky-drop-restart")).toBeEnabled();
  await submit.click();
  await expect.poll(() => signInRequests).toBe(2);
});

test("로그인 이동 요청이 실패하면 기록 중 상태를 풀고 연결 오류를 알린다", async ({ page }) => {
  await page.route("**/api/auth/signin/google*", route => route.abort());
  const submit = await openLoginRequiredResult(page);
  await submit.click();
  await expect(page.getByText(game.apiUnavailable, { exact: true })).toBeVisible();
  await expect(submit).toHaveText(game.loginAndSubmit);
  await expect(submit).toBeEnabled();
});

for (const raw of [
  "{",
  "[]",
  JSON.stringify({ gameName: "sky-drop", score: -100, timestamp: 1 }),
  JSON.stringify({ gameName: "wordle", score: 100, timestamp: 1 }),
]) {
  test(`파손·다른 게임 pendingScore ${raw}는 무시하고 새 게임을 연다`, async ({ page }) => {
    await page.addInitScript(value => localStorage.setItem("pendingScore", value), raw);
    await start(page);
    await expect(page.getByTestId("sky-drop-score")).toHaveText("0");
  });
}

const authenticate = async (page: Page) => {
  await page.route("**/api/auth/session", route =>
    route.fulfill({
      json: {
        user: { id: "test-player", name: "Test Player" },
        expires: "2099-01-01T00:00:00Z",
        idToken: "test-id-token",
        idTokenExpiresAt: 4102444800,
      },
    }),
  );
  await page.addInitScript(() =>
    localStorage.setItem(
      "pendingScore",
      JSON.stringify({ gameName: "sky-drop", score: 1200, timestamp: Date.now(), playTime: 42 }),
    ),
  );
};

test("점수·플레이 시간 제출은 한 번만 실행하고 결과 ID로 공유한다", async ({ page }) => {
  await authenticate(page);
  const requests: unknown[] = [];
  await page.route("**/game/result", async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({
      json: {
        id: "0cba51f6-c832-4e29-97a5-b4f4677b63c1",
        score: 1200,
        rank: 2,
        weeklyRank: 1,
        bestScore: 1200,
      },
    });
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.shared = text;
        },
      },
    });
  });
  await gotoWithRetry(page, path);
  await expect(page.getByTestId("sky-drop-submit")).toHaveText(game.submitted);
  await expect(page.getByTestId("sky-drop-submit")).toBeDisabled();
  expect(requests).toEqual([{ gameType: "SKY_DROP", score: 1200, playTime: 42 }]);
  await page.getByTestId("sky-drop-share").click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-shared",
    /\/ko-KR\/share\/0cba51f6-c832-4e29-97a5-b4f4677b63c1/,
  );
  expect(await page.evaluate(() => localStorage.getItem("pendingScore"))).toBeNull();
});

test("점수 제출 중에 복원 이벤트가 와도 기록 중 상태를 유지한다", async ({ page }) => {
  await authenticate(page);
  let release = () => {};
  const held = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route("**/game/result", async route => {
    await held;
    await route.fulfill({ json: { id: "0cba51f6-c832-4e29-97a5-b4f4677b63c1", score: 1200 } });
  });
  await gotoWithRetry(page, path);
  const submit = page.getByTestId("sky-drop-submit");
  await expect(submit).toHaveText(game.submitting);
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
  );
  await page.clock.runFor(1000);
  await expect(submit).toHaveText(game.submitting);
  await expect(submit).toBeDisabled();
  release();
  await expect(submit).toHaveText(game.submitted);
});

for (const status of [401, 503]) {
  test(`${status} 점수 저장 실패는 성공으로 숨기거나 무한 재시도하지 않는다`, async ({ page }) => {
    await authenticate(page);
    let attempts = 0;
    await page.route("**/game/result", route => {
      attempts++;
      return route.fulfill({ status, json: { message: "test failure" } });
    });
    await gotoWithRetry(page, path);
    await expect(page.getByTestId("sky-drop-submit")).toHaveText(
      status === 401 ? game.loginAndSubmit : game.submitScore,
    );
    await page.clock.runFor(5000);
    expect(attempts).toBe(1);
    await expect(page.getByTestId("sky-drop-submit")).toBeEnabled();
    if (status === 503) {
      await page.getByTestId("sky-drop-submit").click();
      await expect.poll(() => attempts).toBe(2);
    }
  });
}

test("오디오 재생 실패에도 DOM 게임이 계속 진행된다", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = () =>
      Promise.reject(new DOMException("Blocked", "NotAllowedError"));
  });
  await start(page);
  await page.keyboard.press("q");
  await page.keyboard.press("w");
  expect(await counts(page)).toEqual([2, 4, 3]);
  await page.getByRole("button", { name: game.skyDrop.mute }).click();
  await expect(page.getByRole("button", { name: game.skyDrop.unmute })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

for (const viewport of [
  { width: 360, height: 780 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 844, height: 390 },
]) {
  test(`${viewport.width}×${viewport.height}에서 터치·회전·일시정지 조작에 넘침이 없다`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await gotoWithRetry(page, path);
    const startButton = page.getByTestId("game-start-button");
    await expect(startButton).toBeEnabled();
    await expect(startButton).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("game-exit-button")).toBeInViewport({ ratio: 1 });
    await freeze(page);
    await startButton.click();
    await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
    await expect(page.getByTestId("sky-drop-block")).toHaveCount(9);
    await page.getByTestId("sky-drop-column-0").tap();
    await page.getByTestId("sky-drop-column-1").tap();
    expect(await counts(page)).toEqual([2, 4, 3]);
    const boardBox = await page.getByTestId("sky-drop-board").boundingBox();
    expect(boardBox!.width).toBeGreaterThan(200);
    expect(boardBox!.height).toBeGreaterThan(120);
    await expect(
      page.getByRole("button", { name: game.skyDrop.pause, exact: true }),
    ).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.setViewportSize({ width: viewport.height, height: viewport.width });
    expect(await counts(page)).toEqual([2, 4, 3]);
    await page.getByRole("button", { name: game.skyDrop.pause, exact: true }).click();
    await expect(page.getByRole("button", { name: game.exit, exact: true })).toBeInViewport();
  });
}

// 손가락이 겹치거나 떼기 전의 순간은 tap()으로 만들 수 없어 터치 입력을 직접 보낸다.
const openTouch = async (page: Page) => {
  test.skip(test.info().project.name.startsWith("webkit"), "CDP는 Chromium에서만 쓸 수 있다");
  const client = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const center = async (column: number): Promise<[number, number]> => {
    const box = (await page.getByTestId(`sky-drop-column-${column}`).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  return { send, center };
};

test("손을 떼기 전에 누르는 순간 집고 뗄 때 한 번 더 처리하지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const { send, center } = await openTouch(page);
  await send("touchStart", [await center(0)]);
  await expect(page.getByTestId("sky-drop-column-0")).toHaveAttribute("aria-pressed", "true");
  await send("touchEnd", []);
  await page.waitForTimeout(100);
  expect(await counts(page)).toEqual([2, 3, 3]);

  // 마우스도 누르는 순간 놓고, 오른쪽 버튼은 조작으로 치지 않는다.
  const [x, y] = await center(1);
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "right" });
  await page.mouse.up({ button: "right" });
  expect(await counts(page)).toEqual([2, 3, 3]);
  await page.mouse.down();
  expect(await counts(page)).toEqual([2, 4, 3]);
  await page.mouse.up();
  expect(await counts(page)).toEqual([2, 4, 3]);

  // 보조 기술과 키보드의 실행은 누름 없이 click만 온다.
  await page.getByTestId("sky-drop-column-2").evaluate((lane: HTMLButtonElement) => lane.click());
  await page.getByTestId("sky-drop-column-0").focus();
  await page.keyboard.press("Enter");
  expect(await counts(page)).toEqual([3, 4, 2]);
});

test("두 엄지가 겹쳐 눌러도 두 번 다 듣는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const { send, center } = await openTouch(page);
  const [left, middle] = [await center(0), await center(1)];
  await send("touchStart", [left]);
  await send("touchStart", [left, middle]);
  await send("touchEnd", []);
  await page.waitForTimeout(100);
  expect(await counts(page)).toEqual([2, 4, 3]);
  await expect(page.locator('[data-held="true"]')).toHaveCount(0);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
});

test("판을 끝낸 손가락을 떼도 그 자리에 나타난 결과 버튼이 눌리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  for (let i = 0; i < 400 && (await counts(page))[0] < 12; i++) await page.clock.runFor(100);
  expect(await counts(page)).toEqual([12, 12, 12]);
  await page.keyboard.press("q");
  const { send, center } = await openTouch(page);
  const point: [number, number] = [(await center(1))[0], 555];
  await send("touchStart", [point]);
  const restart = page.getByTestId("sky-drop-restart");
  await expect(restart).toBeVisible();
  // 손가락 밑에 다시 하기 버튼이 실제로 와 있어야 의미가 있는 검사다.
  expect(
    await restart.evaluate(
      (button, [x, y]) => button.contains(document.elementFromPoint(x, y)),
      point,
    ),
  ).toBe(true);
  await send("touchEnd", []);
  await page.waitForTimeout(300);
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "over");
  await restart.tap();
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
});

test("음소거로 시작해도 시작 버튼에서 효과음 재생 권한을 받아 둔다", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("skyDropMuted", "1");
    const plays: string[] = [];
    Object.assign(window, { plays });
    HTMLMediaElement.prototype.play = async function () {
      plays.push(`${window.event?.type}:${this.muted ? "silent" : "audible"}`);
    };
  });
  await start(page);
  expect(await page.evaluate(() => (window as unknown as { plays: string[] }).plays)).toEqual(
    Array(4).fill("click:silent"),
  );
});

const fullRanking = [24, 22, 20].map((score, index) => ({
  rank: index + 1,
  score,
  createdAt: "2026-11-21T00:00:00Z",
  user: { displayName: `player ${index + 1}` },
}));
const openReadyWithRanking = async (page: Page, locale: string) => {
  await page.route("**/game/ranking*", route => route.fulfill({ json: fullRanking }));
  await gotoWithRetry(page, `/${locale}/game/sky-drop`);
  const ready = page.getByTestId("sky-drop-ready");
  await expect(ready.getByRole("listitem")).toHaveCount(fullRanking.length);
  return ready;
};

for (const viewport of [
  { width: 1280, height: 600 },
  { width: 1024, height: 600 },
  { width: 1366, height: 650 },
  { width: 844, height: 390 },
]) {
  test(`낮은 창 ${viewport.width}×${viewport.height}의 시작 화면이 스크롤 없이 다 보인다`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    for (const locale of ["ko-KR", "en-US", "ja-JP"]) {
      const ready = await openReadyWithRanking(page, locale);
      await expect(page.getByTestId("game-start-button")).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("game-exit-button")).toBeInViewport({ ratio: 1 });
      expect(await ready.evaluate(element => element.scrollHeight - element.clientHeight)).toBe(0);
    }
  });
}

test("내용이 다 들어가지 않는 창에서도 시작 버튼은 아래에 붙어 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 340 });
  const ready = await openReadyWithRanking(page, "ko-KR");
  expect(
    await ready.evaluate(element => element.scrollHeight - element.clientHeight),
  ).toBeGreaterThan(0);
  await expect(page.getByTestId("game-start-button")).toBeInViewport({ ratio: 1 });
  await page.getByTestId("game-start-button").click();
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
});

for (const [width, height] of [
  [568, 320],
  [640, 360],
  [667, 375],
  [699, 390],
  [700, 390],
]) {
  test(`가로 휴대폰 ${width}×${height}에서 판과 정보가 겹치지 않고 다 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page);
    const board = (await page.getByTestId("sky-drop-board").boundingBox())!;
    const score = (await page.getByTestId("sky-drop-score").boundingBox())!;
    const pause = (await page
      .getByRole("button", { name: game.skyDrop.pause, exact: true })
      .boundingBox())!;
    expect(board.height).toBeGreaterThan(height * 0.8);
    expect(board.y + board.height).toBeLessThanOrEqual(height);
    expect(score.x + score.width).toBeLessThanOrEqual(board.x);
    expect(board.x + board.width).toBeLessThanOrEqual(pause.x);
    expect(pause.x + pause.width).toBeLessThanOrEqual(width);
  });
}

const expectHeldStatus = async (page: Page, advice: string) => {
  const held = Number(await page.locator('[data-held="true"]').getAttribute("data-color"));
  await expect(page.getByTestId("sky-drop-playfield").getByRole("status")).toHaveText(
    formatMessage("ko-KR", game.skyDrop.heldStatus, {
      color: game.skyDrop.colors[colorKeys[held]],
      advice,
    }),
  );
};

test("들고 있는 사이 원래 열이 차면 취소 대신 놓을 수 있는 열을 알린다", async ({ page }) => {
  await start(page);
  // 세 열이 11칸이 될 때까지 기다린 뒤, 가운데를 하나 비우고 왼쪽을 12칸으로 채운다.
  while ((await counts(page))[0] < 11) await page.clock.runFor(100);
  await page.keyboard.press("w");
  await page.keyboard.press("q");
  await expect.poll(() => counts(page)).toEqual([12, 10, 11]);
  await page.keyboard.press("q");
  const board = page.getByTestId("sky-drop-board");
  const inRight = { lane: game.skyDrop.lanes.right };
  const matchHint = formatMessage("ko-KR", game.skyDrop.placeMatchHint, inRight);
  await expect(page.getByText(matchHint, { exact: true })).toBeVisible();
  while ((await counts(page))[0] < 12) await page.clock.runFor(100);
  // 가운데는 한 칸이 비었고, 오른쪽은 가득 찼지만 노랑 3개가 되어 살 수 있다.
  const hint = formatMessage("ko-KR", game.skyDrop.returnOverMatchHint, inRight);
  await expect(page.getByText(hint, { exact: true })).toBeVisible();
  // 낭독기에는 집은 색에 이어 화면과 같은 안내를 전한다.
  await expectHeldStatus(page, hint);
  // 든 블록이 원래 열의 마지막 블록을 가리지 않는다. 새 줄에 밀려 내려가는 이동이 끝난 자리를 잰다.
  const heldGap = async () => {
    const heldBox = (await page.locator('[data-held="true"] > *').boundingBox())!;
    const lastBox = (await page.locator('[data-column="0"][data-row="11"] > *').boundingBox())!;
    return heldBox.y - (lastBox.y + lastBox.height);
  };
  await expect.poll(heldGap).toBeGreaterThanOrEqual(0);
  await expect(board.getByRole("button").nth(0)).toHaveAccessibleName(
    new RegExp(`${game.skyDrop.returnOver}$`),
  );
  await expect(board.getByRole("button").nth(2)).toHaveAccessibleName(
    new RegExp(`${game.skyDrop.placeMatch}$`),
  );
  await page.keyboard.press("e");
  await expect(page.getByTestId("sky-drop-score")).not.toHaveText("0");
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
});

test("새 줄이 오면 막힐 자리는 미리 알리고 줄이 내려오는 순간 바로 바꾼다", async ({ page }) => {
  await start(page);
  while ((await counts(page))[0] < 11) await page.clock.runFor(100);
  // 오른쪽 블록은 다른 두 열에서 맞출 짝이 없다. 두 열에는 한 칸씩 남는다.
  await page.keyboard.press("e");
  const landing = page.locator("[data-placement][data-closing]:not([data-urgent])").first();
  await expect(landing).toHaveAttribute("data-closing", "false");
  const closing = page.getByText(game.skyDrop.closing);
  await expect(closing).toHaveCount(0);
  const rows = (await counts(page))[0];
  let waited = 0;
  while ((await closing.count()) === 0 && waited < 4000) {
    await page.clock.runFor(50);
    waited += 50;
  }
  await expect(landing).toHaveAttribute("data-placement", "safe");
  await expect(landing).toHaveAttribute("data-closing", "true");
  await expect(page.getByTestId("sky-drop-column-0")).toHaveAccessibleName(
    new RegExp(`${game.skyDrop.closing}$`),
  );
  // 남은 두 열이 모두 막히므로 옮기라는 말 대신 되돌리라고 알리고, 낭독기에도 전한다.
  await expect(page.getByText(game.skyDrop.returnSoonHint, { exact: true })).toBeVisible();
  await expectHeldStatus(page, game.skyDrop.returnSoonHint);
  // 100ms 틱을 기다리지 않고, 예정된 시각에 줄과 끝나는 표시가 함께 나타난다.
  while ((await counts(page))[0] === rows) await page.clock.runFor(10);
  await expect(landing).toHaveAttribute("data-placement", "over");
  await expect(landing).toHaveAttribute("data-closing", "false");
});

test("아무것도 들지 않아도 위험해지거나 열이 가득 차는 순간을 낭독기에 한 번씩 알린다", async ({
  page,
}) => {
  await start(page);
  const status = page.getByTestId("sky-drop-playfield").getByRole("status");
  while ((await counts(page))[0] < 9) await page.clock.runFor(100);
  await expect(status).toHaveText("");
  while ((await counts(page))[0] < 10) await page.clock.runFor(100);
  // 처음 위험해질 때는 화면 안내를 그대로 전하고, 그다음 새 줄은 다시 읽지 않는다.
  const entered = await status.textContent();
  expect([game.skyDrop.dangerHint, game.skyDrop.matchReadyHint]).toContain(entered);
  while ((await counts(page))[0] < 11) await page.clock.runFor(100);
  await expect(status).toHaveText(entered!);
  while ((await counts(page))[0] < 12) await page.clock.runFor(100);
  await expect(status).toContainText(
    formatMessage("ko-KR", game.skyDrop.fullLanes, { count: 3, first: "", second: "" }),
  );
});

test("새 줄은 화면을 갱신하는 틱과 어긋나도 예정된 시각에 바로 나타난다", async ({ page }) => {
  await start(page);
  // 멈췄다 이어 하면 100ms 틱이 줄 시각과 50ms 어긋난다.
  await page.clock.runFor(50);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sky-drop-game")).toHaveAttribute("data-state", "playing");
  await page.clock.runFor(2940);
  expect(await counts(page)).toEqual([3, 3, 3]);
  await page.clock.runFor(15);
  expect(await counts(page)).toEqual([4, 4, 4]);
});

for (const delay of [50, 150, 300]) {
  test(`소멸 ${delay}ms 뒤 새 줄이 내려오면 지난 연출이 블록 뒤로 물러난다`, async ({ page }) => {
    await start(page);
    // 첫 줄은 3초에 내려온다. 맞출 손놀림은 미리 해 두고 마지막 한 번만 시각을 맞춘다.
    await page.clock.runFor(3000 - delay);
    await matchThree(page);
    const board = page.getByTestId("sky-drop-board");
    await expect(board).toHaveAttribute("data-match-past", "false");
    const before = await counts(page);
    await page.clock.runFor(delay);
    expect(await counts(page)).toEqual(before.map(count => count + 1));
    await expect(board).toHaveAttribute("data-match-past", "true");
    const layers = await board.evaluate(element =>
      [...element.querySelectorAll<HTMLElement>('[data-expression="happy"]')].map(
        effect => getComputedStyle(effect).zIndex,
      ),
    );
    expect(layers).toEqual(["-1", "-1", "-1"]);
  });
}

test("소멸 직후 같은 자리에 놓은 블록을 지난 연출이 가리지 않는다", async ({ page }) => {
  await start(page);
  await matchThree(page);
  const board = page.getByTestId("sky-drop-board");
  await expect(board).toHaveAttribute("data-match-past", "false");
  // 집은 뒤 다시 놓아도 연출이 앞으로 돌아오지 않는다.
  const column = (await counts(page)).findIndex(count => count > 0);
  await page.keyboard.press("qwe"[column]);
  await expect(board).toHaveAttribute("data-match-past", "true");
  await page.keyboard.press("qwe"[column]);
  await expect(board).toHaveAttribute("data-match-past", "true");
});

for (const [locale, messages] of [
  ["ko-KR", ko],
  ["en-US", en],
  ["ja-JP", ja],
] as const) {
  test(`${locale} 안내와 배율이 작은 가로 휴대폰에서 자리를 벗어나지 않는다`, async ({ page }) => {
    for (const [width, height] of [
      [568, 320],
      [667, 375],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      await gotoWithRetry(page, `/${locale}/game/sky-drop`);
      await expect(page.getByTestId("game-start-button")).toBeEnabled();
      await freeze(page);
      await page.getByTestId("game-start-button").click();
      const copy = messages.Game.skyDrop;
      const expectInside = async (text: string, right: number) => {
        const box = (await page.getByText(text).first().boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(right);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
      };
      const board = (await page.getByTestId("sky-drop-board").boundingBox())!;
      await expectInside(copy.pickHint, width - 8);
      await page.keyboard.press("q");
      await expectInside(
        formatMessage(locale, copy.placeMatchHint, { lane: copy.lanes.right }),
        width - 8,
      );
      await page.keyboard.press("q");
      await expectInside(formatMessage(locale, copy.multiplier, { value: "1.0" }), board.x);
      await page.clock.runFor(25_000);
      await expectInside(formatMessage(locale, copy.multiplierSoon, { value: "1.2" }), board.x);
    }
  });
}

for (const [locale, messages] of [
  ["ko-KR", ko],
  ["en-US", en],
  ["ja-JP", ja],
] as const) {
  test(`${locale} 정보판이 태블릿부터 데스크톱까지 어느 폭에서도 판을 덮거나 넘치지 않는다`, async ({
    page,
  }) => {
    await gotoWithRetry(page, `/${locale}/game/sky-drop`);
    await expect(page.getByTestId("game-start-button")).toBeEnabled();
    await freeze(page);
    await page.getByTestId("game-start-button").click();
    // 배율 예고가 붙어 이름이 가장 길어지는 때를 본다.
    await page.clock.runFor(25_000);
    await expect(
      page.getByText(formatMessage(locale, messages.Game.skyDrop.multiplierSoon, { value: "1.2" })),
    ).toBeVisible();
    // 글꼴이 오기 전의 대체 글꼴 폭을 재지 않는다.
    await page.evaluate(() => document.fonts.ready);
    const stageNames = Object.values(messages.Game.skyDrop.stages);
    for (const width of [390, 560, 700, 767, 768, 860, 940, 960, 1000, 1024, 1060, 1180, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const problems = await page.getByTestId("sky-drop-game").evaluate((frame, names) => {
        const board = frame.querySelector('[data-testid="sky-drop-board"]')!;
        const boardRect = board.getBoundingClientRect();
        const clock = frame.querySelector('[data-testid="sky-drop-time"]')!.getBoundingClientRect();
        const gauge = frame
          .querySelector('[data-testid="sky-drop-spawn-gauge"]')!
          .getBoundingClientRect();
        const isClockCovered =
          gauge.top < clock.bottom &&
          gauge.bottom > clock.top &&
          gauge.left < clock.right &&
          gauge.right > clock.left;
        if (isClockCovered) return ["다음 줄 막대가 시계를 가린다"];
        // 위쪽 정보 막대를 쓰는 폭에서는 콤보가 점수 바로 아래, 판의 왼쪽 끝에 붙는다.
        const combo = frame.querySelector('[data-active][class*="combo"]')!.getBoundingClientRect();
        if (clock.bottom < boardRect.top && Math.abs(combo.left - boardRect.left) > 24)
          return ["콤보가 판에서 떨어져 있다"];
        const score = frame.querySelector('[data-testid="sky-drop-score"]')!;
        const shown = score.textContent;
        score.textContent = "123,480";
        const stageName = frame.querySelector('[class*="stageName"]')!.firstChild!;
        const shownStage = stageName.textContent;
        const findOverflows = () =>
          [...frame.querySelectorAll("header p, header li, header output, header dl *")]
            .filter(element => {
              const rect = element.getBoundingClientRect();
              if (rect.width < 2 || element.closest('[data-active="false"]')) return false;
              const card = element.closest("header > *")!.getBoundingClientRect();
              const isOverBoard =
                rect.right > boardRect.left &&
                rect.left < boardRect.right &&
                rect.bottom > boardRect.top;
              const isOutside = rect.right > card.right + 1 || rect.left < card.left - 1;
              return isOverBoard || isOutside || element.scrollWidth > element.clientWidth + 1;
            })
            .map(element => element.textContent);
        // 어느 단계의 이름이 와도 넘치지 않는지 본다.
        const found = names.flatMap(name => {
          stageName.textContent = name;
          return findOverflows();
        });
        stageName.textContent = shownStage;
        score.textContent = shown;
        return found;
      }, stageNames);
      expect(problems, `${width}px`).toEqual([]);
    }
  });
}

test("밤 직전에 끝난 판은 밤까지 남은 시간을 보여 준다", async ({ page }) => {
  await start(page);
  await page.clock.runFor(31000);
  const result = page.getByTestId("sky-drop-result");
  await expect(page.getByRole("heading", { name: game.gameOver })).toBeFocused();
  await expect(result).toContainText(
    formatMessage("ko-KR", game.skyDrop.untilStage, {
      stage: game.skyDrop.stages.night,
      seconds: 1,
    }),
  );
  await expect(result).toContainText(
    formatMessage("ko-KR", game.skyDrop.survived, { seconds: 29 }),
  );
});

test("오로라까지 버텼지만 첫 메달에 못 미친 판도 생존 시간을 보여 준다", async ({ page }) => {
  await page.addInitScript(() => {
    const score = { gameName: "sky-drop", score: 3500, playTime: 96, timestamp: Date.now() };
    localStorage.setItem("pendingScore", JSON.stringify(score));
  });
  await gotoWithRetry(page, path);
  const result = page.getByTestId("sky-drop-result");
  await expect(result).toContainText(
    formatMessage("ko-KR", game.skyDrop.survived, { seconds: 95 }),
  );
  await expect(result).toContainText(game.skyDrop.stages.aurora);
});

for (const [locale, messages] of [
  ["en-US", en],
  ["ja-JP", ja],
] as const) {
  test(`${locale}의 규칙·일시정지·결과를 번역한다`, async ({ page }) => {
    await gotoWithRetry(page, `/${locale}/game/sky-drop`);
    await expect(page.getByText(messages.Game.skyDrop.rules)).toBeVisible();
    await freeze(page);
    await page.getByTestId("game-start-button").click();
    await page.getByRole("button", { name: messages.Game.skyDrop.pause, exact: true }).click();
    await expect(page.getByRole("heading", { name: messages.Game.skyDrop.paused })).toBeVisible();
    await page.getByRole("button", { name: messages.Game.skyDrop.resume, exact: true }).click();
    await page.clock.runFor(31000);
    await expect(page.getByRole("heading", { name: messages.Game.gameOver })).toBeVisible();
  });
}

// GameConstants.BLOCK_PALETTE와 같은 순서의 색 이름 키.
const colorKeys = ["pink", "orange", "yellow", "green", "sky", "purple", "white", "red"] as const;
// 화면에 놓인 블록의 색을 열마다 아래(집히는 쪽)부터 읽는다. 들고 있는 블록은 뺀다.
const readColumnsBottomUp = (page: Page) =>
  page.locator('[data-testid="sky-drop-block"][data-held="false"]').evaluateAll(elements => {
    const columns: { row: number; color: number }[][] = [[], [], []];
    for (const element of elements)
      columns[Number(element.getAttribute("data-column"))].push({
        row: Number(element.getAttribute("data-row")),
        color: Number(element.getAttribute("data-color")),
      });
    return columns.map(column => column.sort((a, b) => b.row - a.row).map(block => block.color));
  });

for (const [locale, messages] of [
  ["ko-KR", ko],
  ["en-US", en],
  ["ja-JP", ja],
] as const) {
  test(`${locale} 낭독기에 열의 블록 색과 집기·소멸을 알리고 새 줄은 알리지 않는다`, async ({
    page,
  }) => {
    const copy = messages.Game.skyDrop;
    const colorName = (color: number) => copy.colors[colorKeys[color]];
    const columnName = (bottomUp: number[], index: number) => {
      const [first = "", second = "", third = ""] = bottomUp.slice(0, 3).map(colorName);
      return formatMessage(locale, copy.column, {
        number: index + 1,
        count: bottomUp.length,
        colors: formatMessage(locale, copy.columnColors, {
          shown: Math.min(bottomUp.length, 3),
          first,
          second,
          third,
        }),
        key: "QWE"[index],
      });
    };
    // 블록을 들고 있으면, 놓아서 사라지는 열의 이름 끝에 그 결과를 덧붙인다.
    const expectColumnNames = async (columns: number[][], held?: number) => {
      for (const [index, bottomUp] of columns.entries())
        await expect(page.getByTestId(`sky-drop-column-${index}`)).toHaveAccessibleName(
          index > 0 && held !== undefined && bottomUp.slice(0, 2).every(color => color === held)
            ? `${columnName(bottomUp, index)}, ${copy.placeMatch}`
            : columnName(bottomUp, index),
        );
    };

    await gotoWithRetry(page, `/${locale}/game/sky-drop`);
    await expect(page.getByTestId("game-start-button")).toBeEnabled();
    await freeze(page);
    await page.getByTestId("game-start-button").click();
    await expect(page.getByTestId("sky-drop-block")).toHaveCount(9);
    const announcement = page.getByTestId("sky-drop-playfield").getByRole("status");
    const initial = await readColumnsBottomUp(page);
    await expectColumnNames(initial);
    await expect(announcement).toHaveText("");

    await page.keyboard.press("q");
    await expect(announcement).toHaveText(
      formatMessage(locale, copy.heldStatus, {
        color: colorName(initial[0][0]),
        advice: formatMessage(locale, copy.placeMatchHint, { lane: copy.lanes.right }),
      }),
    );
    await expectColumnNames([initial[0].slice(1), initial[1], initial[2]], initial[0][0]);
    await page.keyboard.press("q");
    await expect(announcement).toHaveText(copy.putDown);
    await expectColumnNames(initial);

    await matchThree(page);
    const afterMatch = await readColumnsBottomUp(page);
    const remaining = afterMatch.flat();
    const cleared = [...new Set(initial.flat())].find(
      color =>
        initial.flat().filter(other => other === color).length -
          remaining.filter(other => other === color).length ===
        3,
    );
    expect(cleared).toBeDefined();
    const clearedText = formatMessage(locale, copy.cleared, {
      color: colorName(cleared!),
      points: 100,
    });
    await expect(announcement).toHaveText(clearedText);
    await expectColumnNames(afterMatch);

    await page.clock.runFor(3100);
    await expect(page.getByTestId("sky-drop-block")).toHaveCount(9);
    await expectColumnNames(await readColumnsBottomUp(page));
    await expect(announcement).toHaveText(clearedText);
  });
}

test("빈 열은 낭독기에 비어 있다고 알린다", async ({ page }) => {
  await start(page);
  for (let moved = 0; moved < 3; moved += 1) {
    await page.keyboard.press("q");
    await page.keyboard.press("w");
  }
  await expect(page.getByTestId("sky-drop-column-0")).toHaveAttribute("data-count", "0");
  await expect(page.getByTestId("sky-drop-column-0")).toHaveAccessibleName(
    formatMessage("ko-KR", game.skyDrop.column, { number: 1, count: 0, colors: "", key: "Q" }),
  );
});

test("재로그인이 필요한 복원 결과는 기존 세션으로 자동 제출하지 않는다", async ({ page }) => {
  await authenticate(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      "pendingScore",
      JSON.stringify({
        gameName: "sky-drop",
        score: 1200,
        timestamp: Date.now(),
        playTime: 42,
        requiresManualLogin: true,
      }),
    ),
  );
  let attempts = 0;
  await page.route("**/game/result", route => {
    attempts++;
    return route.fulfill({ json: { score: 1200 } });
  });
  await gotoWithRetry(page, path);
  await expect(page.getByTestId("sky-drop-submit")).toHaveText(game.loginAndSubmit);
  await page.clock.runFor(5000);
  expect(attempts).toBe(0);
});
