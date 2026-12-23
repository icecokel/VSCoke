import { expect, test } from "@playwright/test";
import { resolveLocaleAndMessages, visit } from "./test-helpers";

test.describe("브라우저 capability fallback", () => {
  test("share/clipboard 미지원 환경에서 copy fallback 으로 동작한다", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __vscokeCopyFallbackCalled: boolean }).__vscokeCopyFallbackCalled =
        false;
      const setDescriptor = (target: Navigator, key: keyof Navigator, value: unknown) => {
        try {
          Object.defineProperty(target, key, { configurable: true, value });
        } catch {
          try {
            Object.defineProperty(Object.getPrototypeOf(target), key as string, {
              configurable: true,
              value,
            });
          } catch {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (target as any)[key] = value;
          }
        }
      };

      setDescriptor(navigator, "share" as keyof Navigator, undefined);
      setDescriptor(navigator, "clipboard" as keyof Navigator, {
        writeText: () => Promise.reject(new Error("clipboard blocked")),
      });

      document.execCommand = (command?: string) => {
        if (command === "copy") {
          (
            window as unknown as { __vscokeCopyFallbackCalled: boolean }
          ).__vscokeCopyFallbackCalled = true;
        }
        return true;
      };
    });

    const { locale, messages } = await resolveLocaleAndMessages(page);
    await visit(page, `/${locale}/blog`);

    await page.evaluate(() => {
      const navigatorAny = navigator as unknown as {
        share: unknown;
        clipboard: { writeText: () => Promise<void> };
      };
      navigatorAny.share = undefined;
      navigatorAny.clipboard = {
        writeText: () => Promise.reject(new Error("clipboard blocked")),
      };
      (window as unknown as { __vscokeCopyFallbackCalled: boolean }).__vscokeCopyFallbackCalled =
        false;
      document.execCommand = (command?: string) => {
        if (command === "copy") {
          (
            window as unknown as { __vscokeCopyFallbackCalled: boolean }
          ).__vscokeCopyFallbackCalled = true;
        }
        return true;
      };
    });

    const shareButton = page.getByTestId("share-link-button").first();
    await shareButton.waitFor();
    await shareButton.evaluate(el => (el as HTMLButtonElement).click());
    await expect
      .poll(
        async () => {
          const toastVisible = await page
            .getByText(messages.Share.copied, { exact: false })
            .isVisible()
            .catch(() => false);
          const copyFallbackUsed = await page.evaluate(
            () =>
              (window as unknown as { __vscokeCopyFallbackCalled: boolean })
                .__vscokeCopyFallbackCalled,
          );

          return toastVisible || copyFallbackUsed;
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  });

  test("copy fallback까지 실패하면 복사 완료 대신 실패를 알린다", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("clipboard blocked")) },
      });
      document.execCommand = () => false;
    });

    const { locale, messages } = await resolveLocaleAndMessages(page);
    await visit(page, `/${locale}/blog`);

    const shareButton = page.getByTestId("share-link-button").first();
    // 버튼은 hydration 전에도 보이므로 누른 결과가 나올 때까지 다시 누른다.
    await expect(async () => {
      await shareButton.click();
      await expect(page.getByText(messages.Share.shareFail, { exact: true }).first()).toBeVisible({
        timeout: 2000,
      });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByText(messages.Share.copied, { exact: true })).toHaveCount(0);
  });
});
