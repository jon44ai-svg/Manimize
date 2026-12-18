/**
 * Chat e2e (phone, 390x844 touch) against the deterministic mock LLM:
 * prompt -> scene, patch, settings/key, inspector. Mobile layout is a
 * first-class M2 deliverable (docs/M2-CONTRACT.md addendum); panels may
 * live behind the bottom nav, hence reveal() by tab name.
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
  await reveal(page, "inspector-json", /inspector/i);
  await expect(page.getByTestId("inspector-json")).toContainText("#450a0a", { timeout: 20_000 });

  await screenshot(page, "phone");
});

test("phone: settings and key entry are reachable by touch", async ({ page }) => {
  await openChat(page, mock.port);
  await reveal(page, "settings-open", /settings/i);
  await page.getByTestId("settings-open").tap();

  await expect(page.getByTestId("provider-select")).toBeVisible();
  await page.getByTestId("model-input").fill("mock-1");
  await page.getByTestId("api-key-input").fill("mock-key-not-real");
  await expect(page.getByTestId("api-key-input")).toHaveValue("mock-key-not-real");
  await expect(page.getByTestId("decision-settings")).toBeVisible();
});
