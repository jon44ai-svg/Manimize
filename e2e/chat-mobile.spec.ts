/**
 * Chat e2e (phone, 390x844 touch) against the deterministic mock LLM:
 * prompt -> scene, patch, settings/key, inspector. Mobile layout is a
 * first-class M2 deliverable (docs/M2-CONTRACT.md addendum); panels may
 * live behind the bottom nav, hence reveal() by tab name.
 *
 * Layout regressions from Jo's phone screenshots (2026-12-19): duplicated
 * header/toolbar pushed chat below the fold; bottom nav covered errors.
 */
import { expect, test } from "@playwright/test";
import {
  expectScene,
  openChat,
  reveal,
  screenshot,
  sendPrompt,
  startMock,
  type MockHandle,
} from "./mock-chat";
import { boxOf, expectClearOfBottomNav, expectNoHorizontalOverflow } from "./mobile-layout";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

let mock: MockHandle;

test.beforeAll(async ({}, testInfo) => {
  mock = await startMock(8899 + testInfo.workerIndex);
});

test.afterAll(() => {
  mock.stop();
});

test("phone: prompt -> scene -> patch, with inspector", async ({ page }) => {
  await openChat(page, mock.port);
  await sendPrompt(page, "Show a pendulum with a length slider", true);
  await expectScene(page, /pendulum/i);

  await reveal(page, "chat-input", /chat/i);
  await sendPrompt(page, "Make it red", true);
  await reveal(page, "inspector-summary", /inspector/i);
  // Raw JSON is collapsed by default on phone (inspector declutter).
  await page.getByText("Scene JSON").click();
  await expect(page.getByTestId("inspector-json")).toContainText("#450a0a", { timeout: 20_000 });

  await screenshot(page, "phone");
});

test("phone: settings and key entry are reachable by touch", async ({ page }) => {
  await openChat(page, mock.port);
  // Settings lives in the bottom nav on phones (toolbar copy is hidden).
  await page.getByTestId("nav-settings").tap();

  await expect(page.getByTestId("provider-select")).toBeVisible();
  await page.getByTestId("model-input").fill("mock-1");
  await page.getByTestId("api-key-input").fill("mock-key-not-real");
  await expect(page.getByTestId("api-key-input")).toHaveValue("mock-key-not-real");
  await expect(page.getByTestId("decision-settings")).toBeVisible();
});

test("phone: chat is app-like — compact header, no duplicated toolbar, nav overlaps nothing", async ({
  page,
}) => {
  await openChat(page, mock.port);

  // Compact single-bar header: title + links (way back to Gallery), no
  // tagline block eating the fold.
  const header = page.getByTestId("site-header");
  await expect(header).toBeVisible();
  expect((await boxOf(header)).height).toBeLessThanOrEqual(64);
  await expect(header.getByRole("link", { name: "Gallery" })).toBeVisible();
  await expect(page.locator(".site-tagline")).toBeHidden();

  // Toolbar no longer duplicates the bottom nav's Settings/Inspector.
  await expect(page.getByTestId("settings-open")).toBeHidden();
  await expect(page.getByTestId("inspector-open")).toBeHidden();
  await expect(page.getByTestId("export-project")).toBeVisible();

  // Composer + last message are inside the viewport, above the nav,
  // with no scrolling past chrome and no horizontal overflow.
  await expectClearOfBottomNav(page, page.getByTestId("chat-input"));
  await expectClearOfBottomNav(page, page.getByTestId("chat-send"));
  await expectClearOfBottomNav(page, page.locator(".chat-message").last());
  await expectNoHorizontalOverflow(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("phone: failed turn shows wrapped error above the nav and Retry re-sends", async ({
  page,
}) => {
  // Fail the provider call (however many attempts the pipeline makes)
  // until the test flips the flag, then let the mock answer the retry.
  let failProvider = true;
  await page.route("**/chat/completions", async (route) => {
    if (!failProvider) {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          message:
            "Provider returned error: model google/gemini-helium rejected the " +
            "structured-output request (response_format json_schema unsupported " +
            "for this route, provider detail follows in full so the user can " +
            "see exactly what happened instead of a bare status code)",
        },
      }),
    });
  });

  await openChat(page, mock.port);
  await sendPrompt(page, "Show a pendulum with a length slider", true);

  const error = page.getByTestId("generation-error");
  await expect(error).toBeVisible({ timeout: 20_000 });
  await expect(error).toContainText(/400|Provider returned error/);
  await expectClearOfBottomNav(page, error);
  await expectClearOfBottomNav(page, page.getByTestId("chat-input"));

  const retry = page.getByTestId("chat-retry");
  await expect(retry).toBeVisible();
  await expect(retry).toBeEnabled();
  await expectClearOfBottomNav(page, retry);

  failProvider = false;
  await retry.tap();
  await expectScene(page, /pendulum/i);
  await reveal(page, "chat-messages", /chat/i);
  await expect(page.getByTestId("generation-error")).toHaveCount(0);
});
