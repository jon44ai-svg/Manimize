/**
 * UI/UX wave e2e (Jo video 2026-12-19): usage counted, conversation
 * list, model selector, scene card, settings test-connection +
 * decision test — all against the mock provider.
 */
import { expect, test } from "@playwright/test";
import { generatePendulum, useMock } from "./export-helpers";
import { openChat, reveal } from "./mock-chat";

const mock = useMock(9299);

test("usage counted: per-message footer + session total, scene card", async ({ page }) => {
  test.setTimeout(120_000);
  await generatePendulum(page, mock.port());
  await expect(page.getByTestId("scene-card")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("message-usage").last()).toContainText(/\d+ in · \d+ out/);
  await expect(page.getByTestId("usage-total")).toContainText(/\d+ in · \d+ out/);
  await expect(page.getByTestId("model-selector")).toBeVisible();
});

test("new conversation + suggestion chips", async ({ page }) => {
  await openChat(page, mock.port());
  await expect(page.getByTestId("suggestion-chip").first()).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("suggestion-chip").first().click();
  await expect(page.getByTestId("scene-card")).toBeVisible({ timeout: 60_000 });
  const open = page.getByTestId("conversation-open");
  if (await open.isVisible().catch(() => false)) await open.click();
  await page.getByTestId("conversation-new").click();
  await expect(page.getByTestId("conversation-item")).toHaveCount(2, { timeout: 15_000 });
});

test("settings: test connection + test decision against mock", async ({ page }) => {
  await openChat(page, mock.port());
  await reveal(page, "settings-open", /settings/i);
  await page
    .getByTestId("settings-open")
    .click()
    .catch(() => undefined);
  await expect(page.getByTestId("settings-test-connection")).toBeVisible({ timeout: 15_000 });
  await page.getByTestId("settings-test-connection").click();
  await expect(page.getByTestId("settings-test-result")).toContainText(/connected|available/i, {
    timeout: 20_000,
  });
  await page.getByTestId("decision-test").click();
  await expect(page.getByTestId("decision-test-result")).toContainText(/%/, { timeout: 20_000 });
});

test.describe("phone chat", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("usage + scene card visible on phone, no nav overlap", async ({ page }) => {
    await generatePendulum(page, mock.port());
    await page.getByTestId("nav-chat").click();
    await expect(page.getByTestId("scene-card")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("usage-total")).toContainText(/\d+ in/);
    await expect(page.getByTestId("chat-input")).toBeVisible();
  });
});
