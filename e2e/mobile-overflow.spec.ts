/**
 * Mobile overflow + hydration regressions (wave3 stream B, Jo's realme
 * screenshots 2026-12-20): left-edge clipping in Settings/Account,
 * model menu off-screen, false OpenAI/no-model/No-key header, and the
 * "Provider toggles are unavailable." banner. Asserted at 390 and 412.
 */
import { expect, test } from "@playwright/test";
import { expectNoViewportOverflow } from "./mobile-layout";
import { openChat, startMock, type MockHandle } from "./mock-chat";

test.beforeEach(() => {
  // Shared-machine contention (parallel waves) makes 30s flaky.
  test.setTimeout(90_000);
});

let mock: MockHandle;
test.beforeAll(async ({}, testInfo) => {
  mock = await startMock(8999 + testInfo.workerIndex);
});
test.afterAll(() => mock.stop());

for (const width of [390, 412]) {
  test.describe(`phone ${width}px`, () => {
    test.use({
      viewport: { width, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });

    test("chat, drawer, model menu, settings, inspector, stage never overflow", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openChat(page, mock.port);
      await expectNoViewportOverflow(page, "chat");

      // Model selector menu is a sheet inside the viewport.
      await page.getByTestId("model-selector").tap();
      await expect(page.locator(".model-menu")).toBeVisible();
      await expectNoViewportOverflow(page, "model menu");
      await page.keyboard.press("Escape");

      // Conversation drawer.
      await page.getByTestId("conversation-open").tap();
      await expect(page.getByTestId("export-project")).toBeVisible();
      // Wait out the drawer slide-in transition before measuring.
      await expect
        .poll(async () => (await page.locator(".conversation-list-panel").boundingBox())?.x ?? -1, {
          timeout: 5_000,
        })
        .toBeGreaterThanOrEqual(0);
      await expectNoViewportOverflow(page, "drawer");
      await page.locator(".conversation-backdrop").tap({ position: { x: width - 5, y: 400 } });

      // Settings incl. account card at the bottom (left-clipping site).
      await page.getByTestId("nav-settings").tap();
      await expect(page.getByTestId("provider-select")).toBeVisible();
      await expectNoViewportOverflow(page, "settings top");
      await page.getByTestId("account-settings").scrollIntoViewIfNeeded();
      await expectNoViewportOverflow(page, "settings account");
      // Picker buttons render at >=16px (no zoom/oversize).
      const selectFont = await page
        .locator(".settings-panel .ctl-picker-button")
        .first()
        .evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
      expect(selectFont).toBeGreaterThanOrEqual(16);

      await page.getByTestId("nav-inspector").tap();
      await expectNoViewportOverflow(page, "inspector");
      await page.getByTestId("nav-stage").tap();
      await expectNoViewportOverflow(page, "stage");
      await page.getByTestId("nav-chat").tap();
      await expectNoViewportOverflow(page, "chat again");
    });
  });
}

test.describe("hydration (390px)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("configured OpenRouter + key shows immediately, model preselected, toggles work", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const provider = {
        id: "openrouter",
        name: "OpenRouter",
        protocol: "openai-chat",
        baseUrl: "https://openrouter.ai/api/v1",
        authStyle: "bearer",
        requiresKey: true,
        model: "",
        capabilities: {
          streaming: true,
          structuredOutput: "json-schema",
          modelList: true,
          usage: true,
        },
        extraHeaders: {},
      };
      localStorage.setItem(
        "manimize.providers.v1",
        JSON.stringify({ providers: [provider], selectedProviderId: "openrouter" }),
      );
      localStorage.setItem(
        "manimize.rememberedKeys.v1",
        JSON.stringify({ openrouter: "sk-test-not-real" }),
      );
    });
    await page.goto("/chat");
    await expect(page.getByTestId("chat-page")).toBeVisible();
    // Header reflects the configured provider (not OpenAI) and the
    // preselected built-in default model (not "no model").
    const selector = page.getByTestId("model-selector");
    await expect(selector).toContainText("OpenRouter");
    await expect(selector).not.toContainText("no model");
    await expect(selector).toContainText("deepseek/deepseek-chat");

    await page.getByTestId("nav-settings").tap();
    await expect(page.getByTestId("settings-summary")).toContainText("OpenRouter");
    await expect(page.getByTestId("provider-settings")).toContainText("Key set");
    // Built-in shortlist is available without any fetch.
    await expect(page.getByTestId("model-list")).toContainText("openai/gpt-4o-mini");
    // Toggling works and never shows the false unavailable banner.
    await page.getByTestId("provider-select-toggle-openai").tap();
    await expect(page.getByText("Provider toggles are unavailable.")).toHaveCount(0);
    await expectNoViewportOverflow(page, "hydrated settings");
  });
});
