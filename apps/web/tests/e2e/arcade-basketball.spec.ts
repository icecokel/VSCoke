import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  escapeRegExp,
  gotoWithRetry,
  loadMessages,
  resolveLocaleAndMessages,
} from "./test-helpers";

test.beforeEach(async ({ page }) => {
  await page.route("**/game/ranking*", route => route.fulfill({ json: [] }));
  await page.route("**/api/auth/session", route => route.fulfill({ json: null }));
  await page.addInitScript(() => {
    Math.random = () => 0.7;
  });
});

const prepareClock = async (page: Page) => {
  await page.clock.install();
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1_000);
};

const startRound = async (page: Page) => {
  const locale = "ko-KR";
  const messages = loadMessages(locale);
  await gotoWithRetry(page, `/${locale}/game/arcade-basketball`);
  await prepareClock(page);
  const copy = messages.Game.arcadeBasketball;
  await page.getByRole("button", { name: copy.start, exact: true }).click();
  await page.clock.runFor(3_040);
  return copy;
};

const pickBall = async (page: Page, name: string) => {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByTestId("basketball-held-ball")).toBeVisible();
};

const releaseShot = async (page: Page, durationMs: number) => {
  await page.keyboard.down("Space");
  await page.clock.runFor(durationMs);
  await page.keyboard.up("Space");
};

const holdSpace = async (page: Page, durationMs: number) => {
  await releaseShot(page, durationMs);
  await page.clock.runFor(740);
};

const getBounds = async (ball: Locator) => {
  await expect(ball).toBeVisible();
  const bounds = await ball.boundingBox();
  if (!bounds) throw new Error("농구공이 표시되지 않았습니다.");
  return bounds;
};

const getBallCenterY = async (ball: Locator) => {
  const bounds = await getBounds(ball);
  return bounds.y + bounds.height / 2;
};

test("게임 센터에서 열고 카운트다운 뒤 키보드로 득점한다", async ({ page }) => {
  const { locale, messages } = await resolveLocaleAndMessages(page);
  const copy = messages.Game.arcadeBasketball;
  await gotoWithRetry(page, `/${locale}/game`);
  await page.getByRole("button", { name: new RegExp(escapeRegExp(copy.title)) }).click();
  await expect(page.getByRole("heading", { name: copy.title })).toBeVisible();
  await prepareClock(page);

  const countdown = page.getByTestId("basketball-countdown");
  const score = page.getByTestId("basketball-score");
  const time = page.getByTestId("basketball-time");
  const power = page.getByRole("meter", { name: copy.power });
  await page.getByRole("button", { name: copy.start, exact: true }).click();
  await expect(countdown).toHaveText("3");
  await expect(time).toHaveText("00:30");
  await page.keyboard.down("Space");
  await page.clock.runFor(1_040);
  await page.keyboard.up("Space");
  await expect(countdown).toHaveText("2");
  await expect(power).toHaveAttribute("aria-valuenow", "0");
  await page.clock.runFor(2_000);
  await expect(countdown).toBeHidden();
  await expect(page.getByRole("button", { name: copy.shoot })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("basketball-held-ball")).toBeVisible();

  await page.keyboard.down("Space");
  await page.clock.runFor(660);
  await expect(power).toHaveAttribute("data-perfect", "true");
  await expect(score).toHaveText("00");
  await page.keyboard.up("Space");
  await page.clock.runFor(740);
  await expect(page.getByTestId("basketball-feedback")).toContainText(copy.basket);
  await expect(score).toHaveText("01");
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`슛을 놓으면 공이 올라갔다가 골대로 내려온다 (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    const copy = await startRound(page);
    await pickBall(page, copy.pickLeft);
    const heldBall = page.getByTestId("basketball-held-ball");
    const shotBall = page.getByTestId("basketball-shot-ball");
    const score = page.getByTestId("basketball-score");

    await page.keyboard.down("Space");
    await page.clock.runFor(660);
    const heldCenter = await getBallCenterY(heldBall);
    await page.keyboard.up("Space");

    await page.clock.runFor(290);
    const risingCenter = await getBallCenterY(shotBall);
    await page.clock.runFor(160);
    const apexCenter = await getBallCenterY(shotBall);
    await page.clock.runFor(170);
    const descendingCenter = await getBallCenterY(shotBall);

    expect(risingCenter).toBeLessThan(heldCenter);
    expect(apexCenter).toBeLessThan(risingCenter);
    expect(descendingCenter).toBeGreaterThan(apexCenter);
    await expect(score).toHaveText("00");
    await page.clock.runFor(120);
    await expect(score).toHaveText("01");
  });
}

test("양쪽 공을 집고 먼저 돌아온 공을 다시 사용할 수 있다", async ({ page }) => {
  const copy = await startRound(page);
  const left = page.getByRole("button", { name: copy.pickLeft, exact: true });
  const right = page.getByRole("button", { name: copy.pickRight, exact: true });
  const held = page.getByTestId("basketball-held-ball");
  const shots = page.getByTestId("basketball-shot-ball");

  await expect(page.getByTestId("basketball-tray-ball")).toHaveCount(2);
  await page.keyboard.press("ArrowRight");
  const beforePickup = await getBounds(held);
  await page.clock.runFor(250);
  const afterPickup = await getBounds(held);
  expect(afterPickup.x + afterPickup.width / 2).toBeLessThan(
    beforePickup.x + beforePickup.width / 2,
  );
  await expect(page.getByTestId("basketball-tray-ball")).toHaveCount(1);

  await releaseShot(page, 280);
  await expect(shots).toHaveCount(1);
  await expect(right).toBeHidden();
  await pickBall(page, copy.pickLeft);
  await releaseShot(page, 280);
  await expect(shots).toHaveCount(2);
  await expect(left).toBeHidden();
  await expect(right).toBeHidden();
  await expect(page.getByText(copy.waitingForBall)).toBeVisible();

  await page.clock.runFor(410);
  const contactY = await getBallCenterY(shots.first());
  await page.clock.runFor(100);
  expect(await getBallCenterY(shots.first())).toBeLessThan(contactY);
  await page.clock.runFor(250);
  const rampContactY = await getBallCenterY(shots.first());
  await page.clock.runFor(30);
  expect(await getBallCenterY(shots.first())).toBeLessThan(rampContactY);
  await page.clock.runFor(420);
  await expect(right).toBeVisible();
  await expect(left).toBeHidden();
  await pickBall(page, copy.pickRight);
});

test("짧거나 길게 누른 슛은 실패하고 마우스가 코트 밖에서 놓여도 슛을 판정한다", async ({
  page,
}) => {
  const copy = await startRound(page);
  const feedback = page.getByTestId("basketball-feedback");
  await pickBall(page, copy.pickLeft);
  await holdSpace(page, 280);
  await expect(feedback).toHaveText(copy.short);
  await pickBall(page, copy.pickRight);
  await holdSpace(page, 1_050);
  await expect(feedback).toHaveText(copy.long);
  await expect(page.getByTestId("basketball-score")).toHaveText("00");
  await pickBall(page, copy.pickLeft);

  const court = page.getByRole("button", { name: copy.shoot });
  const art = page.getByTestId("basketball-held-ball");
  await expect(art).toHaveAttribute("draggable", "false");
  const canStartDrag = await art.evaluate(element =>
    element.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true })),
  );
  expect(canStartDrag).toBe(false);

  await court.hover();
  await page.mouse.down();
  await page.mouse.move(2, 2, { steps: 8 });
  await page.clock.runFor(660);
  await expect(page.getByRole("meter", { name: copy.power })).toHaveAttribute(
    "data-perfect",
    "true",
  );
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
  await page.mouse.up();
  await page.clock.runFor(740);
  await expect(feedback).toContainText(copy.basket);
  await expect(page.getByTestId("basketball-score")).toHaveText("01");
});

test("탭이 비활성화되면 시간은 멈추고 충전이 취소된다", async ({ page }) => {
  const copy = await startRound(page);
  const time = page.getByTestId("basketball-time");
  const power = page.getByRole("meter", { name: copy.power });
  await pickBall(page, copy.pickLeft);
  await page.keyboard.down("Space");
  await page.clock.runFor(660);
  await expect(power).toHaveAttribute("data-perfect", "true");

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("dialog", { name: copy.paused })).toBeVisible();
  await expect(time).toHaveText("00:30");
  await page.keyboard.up("Space");
  await page.clock.fastForward(10_000);
  await expect(time).toHaveText("00:30");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  await page.getByRole("button", { name: copy.resume }).click();
  await expect(power).toHaveAttribute("aria-valuenow", "0");
  await page.clock.runFor(450);
  await expect(time).toHaveText("00:29");
  await expect(page.getByTestId("basketball-score")).toHaveText("00");
  await holdSpace(page, 660);
  await expect(page.getByTestId("basketball-score")).toHaveText("01");
});

test("종료 전에 놓은 슛을 판정하고 최고 기록이 새로고침 뒤에도 남는다", async ({ page }) => {
  const copy = await startRound(page);
  const result = page.getByTestId("basketball-result");
  const time = page.getByTestId("basketball-time");
  await pickBall(page, copy.pickLeft);
  await page.clock.fastForward(29_160);
  await page.keyboard.down("Space");
  await page.clock.runFor(660);
  await page.keyboard.up("Space");
  await page.clock.runFor(180);
  await expect(time).toHaveText("00:00");
  await expect(result).toBeHidden();
  await page.clock.runFor(560);
  await expect(result).toBeVisible();
  await expect(page.getByTestId("basketball-best")).toHaveText("1");
  await expect(page.getByTestId("basketball-score")).toHaveText("01");

  await page.reload();
  await expect(page.getByRole("heading", { name: copy.title })).toBeVisible();
  await page.getByRole("button", { name: copy.start, exact: true }).click();
  await page.clock.runFor(3_100);
  await expect(page.getByTestId("basketball-score")).toHaveText("00");
  await pickBall(page, copy.pickRight);
  await page.clock.fastForward(29_500);
  await page.keyboard.down("Space");
  await page.clock.runFor(550);
  await page.keyboard.up("Space");
  await expect(result).toBeVisible();
  await expect(page.getByTestId("basketball-score")).toHaveText("00");
  await expect(page.getByTestId("basketball-best")).toHaveText("1");

  await page.getByRole("button", { name: copy.restart }).click();
  await expect(page.getByTestId("basketball-countdown")).toHaveText("3");
  await expect(time).toHaveText("00:30");
});

test("빈 곳을 눌러 포커스가 빠져도 방향키와 Space로 조작한다", async ({ page }) => {
  const copy = await startRound(page);
  await page.getByTestId("basketball-time").click();
  await expect(page.getByRole("button", { name: copy.shoot })).not.toBeFocused();

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId("basketball-held-ball")).toBeVisible();
  await expect(page.getByRole("button", { name: copy.shoot })).toBeFocused();

  await page.getByTestId("basketball-time").click();
  await holdSpace(page, 660);
  await expect(page.getByTestId("basketball-score")).toHaveText("01");
});

test("로그인에서 돌아와 복원한 결과도 저장된 최고 기록을 보여 준다", async ({ page }) => {
  const copy = loadMessages("ko-KR").Game.arcadeBasketball;
  await page.addInitScript(() => {
    localStorage.setItem("vscoke-arcade-basketball-best", "30");
    sessionStorage.setItem(
      "vscoke-basketball-pending-score",
      JSON.stringify({ score: 7, timestamp: Date.now() }),
    );
  });
  await gotoWithRetry(page, "/ko-KR/game/arcade-basketball");
  await expect(page.getByTestId("basketball-result")).toBeVisible();
  await expect(page.getByTestId("basketball-score")).toHaveText("07");
  await expect(page.getByTestId("basketball-best")).toHaveText("30");
  // 끝난 판에는 집을 공이 없으므로 조작 안내를 보이지 않는다.
  await expect(page.getByText(copy.pickInstruction)).toBeHidden();
});

test("종료 순간에 누른 슛 키가 결과를 지우고 새 판을 시작하지 않는다", async ({ page }) => {
  const copy = await startRound(page);
  const result = page.getByTestId("basketball-result");
  const score = page.getByTestId("basketball-score");
  await pickBall(page, copy.pickLeft);
  await holdSpace(page, 660);
  await pickBall(page, copy.pickRight);
  await page.clock.fastForward(28_000);
  await page.keyboard.down("Enter");
  await page.clock.runFor(1_000);
  await expect(result).toBeVisible();

  // 계속 누르고 있으면 키 반복이, 슛 리듬대로 다시 누르면 새 입력이 들어온다.
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await page.keyboard.press("Space");
  await expect(result).toBeVisible();
  await expect(score).toHaveText("01");

  const restart = page.getByRole("button", { name: copy.restart, exact: true });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(restart).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("basketball-countdown")).toHaveText("3");
  await expect(score).toHaveText("00");
});

for (const viewport of [
  { width: 844, height: 390 },
  { width: 667, height: 375 },
  { width: 1280, height: 480 },
]) {
  test(`${viewport.width}×${viewport.height}에서 코트가 충분히 크고 조작이 틀 안에 있다`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const copy = await startRound(page);
    const frame = page.getByTestId("arcade-basketball");
    const court = page.getByRole("button", { name: copy.shoot });
    const expectInside = async (target: Locator, container: Locator) => {
      const [inner, outer] = [await getBounds(target), await getBounds(container)];
      expect(inner.x).toBeGreaterThanOrEqual(outer.x);
      expect(inner.y).toBeGreaterThanOrEqual(outer.y);
      expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
      expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
    };

    const { y, height } = await getBounds(frame);
    expect(y + height).toBeLessThanOrEqual(viewport.height);
    expect((await getBounds(court)).width).toBeGreaterThan(200);
    await expectInside(page.getByRole("button", { name: copy.pause, exact: true }), frame);
    await expectInside(page.getByRole("button", { name: copy.mute, exact: true }), frame);
    await expectInside(page.getByRole("meter", { name: copy.power }), frame);
    await expectInside(page.getByText(copy.pickInstruction), frame);

    await pickBall(page, copy.pickLeft);
    await holdSpace(page, 660);
    await page.clock.fastForward(30_100);
    await page.clock.runFor(1_000);
    const result = page.getByTestId("basketball-result");
    await expectInside(result.getByRole("heading", { name: copy.finished }), result);
    const game = loadMessages("ko-KR").Game;
    for (const name of [game.loginAndSubmit, copy.restart, copy.share, game.exit]) {
      await expectInside(result.getByRole("button", { name, exact: true }), result);
    }
  });
}

test("일시정지와 결과 화면에서 게임 센터로 나간다", async ({ page }) => {
  const { locale, messages } = await resolveLocaleAndMessages(page);
  const copy = await startRound(page);
  const gameCenterPath = new RegExp(`/${escapeRegExp(locale)}/game$`);
  const exitName = messages.Game.exit;
  await page.getByRole("button", { name: copy.pause, exact: true }).click();
  await page
    .getByRole("dialog", { name: copy.paused })
    .getByRole("button", { name: exitName, exact: true })
    .click();
  await expect(page).toHaveURL(gameCenterPath);

  await startRound(page);
  await page.clock.fastForward(30_100);
  await page.clock.runFor(1_000);
  await page
    .getByTestId("basketball-result")
    .getByRole("button", { name: exitName, exact: true })
    .click();
  await expect(page).toHaveURL(gameCenterPath);
});

test.describe("모바일 터치", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("기본 터치 제스처를 막고 길게 눌렀다 떼면 한 번만 슛을 쏜다", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "실제 터치 시퀀스는 Chromium CDP로 실행한다.");
    const copy = await startRound(page);
    await page.getByRole("button", { name: copy.pickRight, exact: true }).tap();
    await expect(page.getByTestId("basketball-held-ball")).toBeVisible();
    const court = page.getByRole("button", { name: copy.shoot });
    const bounds = await court.boundingBox();
    if (!bounds) throw new Error("농구 코트가 표시되지 않았습니다.");
    await court.evaluate(button => {
      button.addEventListener(
        "touchstart",
        event => button.setAttribute("data-touch-canceled", String(event.defaultPrevented)),
        { once: true, passive: true },
      );
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height * 0.8 }],
    });
    await expect(court).toHaveAttribute("data-touch-canceled", "true");
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: bounds.x + 10, y: Math.max(1, bounds.y - 15) }],
    });
    await page.clock.runFor(700);
    await expect(page.getByRole("meter", { name: copy.power })).toHaveAttribute(
      "data-perfect",
      "true",
    );
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.clock.runFor(1_250);
    await expect(page.getByTestId("basketball-score")).toHaveText("01");
  });
});

test("판이 흐를수록 득점 구간이 좁아지고 게이지가 빨라진다", async ({ page }) => {
  const copy = await startRound(page);
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  const meter = page.getByRole("meter", { name: copy.power });
  const targets = meter.locator('[data-target="true"]');
  const measurePower = async () => {
    await page.keyboard.down("Space");
    await page.clock.runFor(300);
    const power = Number(await meter.getAttribute("aria-valuenow"));
    await page.keyboard.up("Space");
    return power;
  };
  await pickBall(page, copy.pickLeft);
  await expect(targets).toHaveCount(4);
  const earlyPower = await measurePower();

  await page.clock.fastForward(26_000);
  await page.clock.runFor(50);
  await pickBall(page, copy.pickRight);
  await expect(targets).toHaveCount(2);
  expect(await measurePower()).toBeGreaterThan(earlyPower + 10);
});

test("연속 골과 정중앙 보너스를 점수와 결과 통계에 반영하고 공유한다", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        document.documentElement.dataset.shared = JSON.stringify(data);
      },
    });
  });
  const copy = await startRound(page);
  const score = page.getByTestId("basketball-score");
  const feedback = page.getByTestId("basketball-feedback");

  await pickBall(page, copy.pickLeft);
  await holdSpace(page, 750);
  await expect(feedback).toContainText("+2");
  await expect(feedback).toContainText(copy.perfect);
  await pickBall(page, copy.pickRight);
  await holdSpace(page, 640);
  await expect(score).toHaveText("03");
  await pickBall(page, copy.pickLeft);
  await holdSpace(page, 640);
  await expect(score).toHaveText("05");
  const streak = copy.streak.replace("{count}", "3");
  await expect(feedback).toContainText(streak);
  await expect(page.getByTestId("basketball-streak")).toHaveText(streak);
  await pickBall(page, copy.pickRight);
  await holdSpace(page, 100);
  await expect(page.getByTestId("basketball-streak")).toBeHidden();

  await page.clock.fastForward(30_000);
  await page.clock.runFor(1_000);
  const stats = page.getByTestId("basketball-stats");
  await expect(stats).toContainText("75%");
  await expect(stats.locator("dd")).toHaveText(["75%", "3", "1"]);
  await expect(page.getByTestId("basketball-best-label")).toHaveText(copy.newRecord);
  await page.getByRole("button", { name: copy.share, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-shared",
    /5.*\/ko-KR\/game\/arcade-basketball/,
  );
});

test("효과음과 진동을 내고 음소거하면 둘 다 멈추며 선택을 기억한다", async ({ page }) => {
  await page.addInitScript(() => {
    const calls = { sounds: 0, vibrations: 0 };
    Object.assign(window, { effectCalls: calls });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      calls.sounds += 1;
      start.call(this, when);
    };
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: () => {
        calls.vibrations += 1;
        return true;
      },
    });
  });
  const readCalls = () =>
    page.evaluate(
      () =>
        (window as unknown as { effectCalls: { sounds: number; vibrations: number } }).effectCalls,
    );
  const copy = await startRound(page);
  await pickBall(page, copy.pickLeft);
  await holdSpace(page, 640);
  const before = await readCalls();
  expect(before.sounds).toBeGreaterThan(0);
  expect(before.vibrations).toBe(2);

  const mute = page.getByRole("button", { name: copy.mute, exact: true });
  await mute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: copy.shoot })).toBeFocused();
  await pickBall(page, copy.pickRight);
  await holdSpace(page, 640);
  expect(await readCalls()).toEqual(before);

  await page.reload();
  await page.getByRole("button", { name: copy.start, exact: true }).click();
  await expect(mute).toHaveAttribute("aria-pressed", "true");
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`림 충돌의 흔들림과 득점 이펙트가 판정에 맞춰 나타난다 (${reducedMotion})`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion });
    const copy = await startRound(page);
    const art = page.getByTestId("basketball-court-art");
    const effect = page.getByTestId("basketball-score-effect");
    await pickBall(page, copy.pickLeft);
    await releaseShot(page, 280);
    await expect(art).toHaveAttribute("data-impact", "false");
    await page.clock.runFor(740);
    await expect(art).toHaveAttribute("data-impact", "true");
    await expect(effect).toHaveCount(0);
    const translation = await art.evaluate(element => getComputedStyle(element).translate);
    if (reducedMotion === "reduce") {
      expect(translation).toBe("none");
    } else {
      expect(translation).not.toBe("0px");
      expect(translation).not.toBe("none");
    }
    await page.clock.runFor(200);
    await expect(art).toHaveAttribute("data-impact", "false");
    await pickBall(page, copy.pickRight);
    await releaseShot(page, 660);
    await page.clock.runFor(740);
    await expect(effect).toBeVisible();
    await expect(art).toHaveAttribute("data-impact", "false");
    if (reducedMotion === "no-preference") {
      await page.getByTestId("arcade-basketball").screenshot({
        path: testInfo.outputPath("basketball-scoring-effect.png"),
      });
    }
    await page.keyboard.press("Escape");
    const opacity = await effect.evaluate(element => getComputedStyle(element).opacity);
    await page.clock.runFor(1000);
    await expect(effect).toHaveCSS("opacity", opacity);
    await page.getByRole("button", { name: copy.resume }).click();
    await page.clock.runFor(500);
    await expect(effect).toHaveCount(0);
  });
}

test("플립 점수판은 09에서 10으로 넘어갈 때 두 자리를 함께 바꾼다", async ({ page }, testInfo) => {
  const copy = await startRound(page);
  const score = page.getByTestId("basketball-score");
  // 한 번 놓쳐 연속을 끊으면 3연속 보너스와 섞여 9점을 거친다.
  for (const [index, [holdMs, total]] of [
    [640, "01"],
    [640, "02"],
    [640, "04"],
    [640, "06"],
    [640, "08"],
    [100, "08"],
    [600, "09"],
    [600, "10"],
  ].entries()) {
    await pickBall(page, index % 2 ? copy.pickRight : copy.pickLeft);
    await holdSpace(page, Number(holdMs));
    await expect(score).toHaveText(String(total));
  }
  const digits = score.getByTestId("basketball-score-digit");
  await expect(digits).toHaveCount(2);
  await expect(digits.first()).toHaveAttribute("data-value", "1");
  await expect(digits.last()).toHaveAttribute("data-value", "0");
  expect(
    await score.evaluate(element => element.getAnimations({ subtree: true }).length),
  ).toBeGreaterThanOrEqual(2);
  await page.getByTestId("arcade-basketball").screenshot({
    path: testInfo.outputPath("basketball-flip-score.png"),
    animations: "disabled",
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await score.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(score).toHaveText("10");
});
