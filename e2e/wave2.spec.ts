/** Wave2 2026-12-20: toggleable providers, favorites, logs, movement times. */
import { expect, test } from "@playwright/test";
import { openChat, reveal, sendPrompt, startMock, type MockHandle } from "./mock-chat";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

let mock: MockHandle;
test.beforeAll(async ({}, testInfo) => {
  mock = await startMock(8899 + testInfo.workerIndex);
});
test.afterAll(() => mock.stop());

test("phone: provider toggle hides it, logs import views, tempo edits", async ({ page }) => {
  await openChat(page, mock.port);
  await page.getByTestId("nav-settings").tap();
  await expect(page.getByTestId("provider-select")).toBeVisible();
  await page.getByTestId("provider-select-search").fill("groq");
  await expect(page.getByTestId("provider-select-option-groq")).toBeVisible();
  await page.getByTestId("provider-select-toggle-groq").click();
  await expect(page.getByTestId("provider-select-toggle-groq")).not.toBeChecked();
  await page.screenshot({
    path: "../your_files/manimize/bugs-2026-12-20/after-provider-toggles-phone.png",
  });

  // Logs: import a pasted export and view it in the inspector.
  await reveal(page, "logs-panel", /inspector/i);
  const exported = JSON.stringify({
    format: "manimize.logs",
    version: 1,
    exportedAt: "2026-12-20T00:00:00.000Z",
    lastTurn: null,
    entries: [
      {
        id: "e1",
        ts: "2026-12-20T00:00:00.000Z",
        kind: "error",
        conversationId: null,
        provider: "OpenRouter",
        model: "deepseek/deepseek-v4.1-flash-1214",
        outcome: "failed",
        attempts: 4,
        structuredMode: null,
        degradation: null,
        validationErrors: ["track targets unknown node"],
        autoFixes: [],
        usage: { inputTokens: 28650, outputTokens: 12820, reasoningTokens: 10173 },
        costUsd: 0.0043,
        durationMs: 79900,
        message: "repair failed sk-should-be-redacted-1234567890",
      },
    ],
  });
  await page.getByTestId("logs-import-paste").fill(exported);
  await page.getByTestId("logs-import-paste-button").tap();
  await expect(page.getByTestId("logs-imported")).toContainText("deepseek");
  await expect(page.getByTestId("logs-imported")).not.toContainText("sk-should-be-redacted");

  // Movement times on stage.
  await reveal(page, "chat-input", /chat/i);
  await sendPrompt(page, "Show a pendulum with a length slider", true);
  await reveal(page, "timeline-panel", /stage/i);
  await page.getByTestId("timeline-panel").locator("summary").tap();
  await expect(page.getByTestId("tempo")).toBeVisible();
  await page.screenshot({
    path: "../your_files/manimize/bugs-2026-12-20/after-movement-times-phone.png",
  });
});

test("phone: temporary chat + slash help", async ({ page }) => {
  await openChat(page, mock.port);
  await page.getByTestId("temporary-toggle").tap();
  await expect(page.getByTestId("temporary-badge")).toBeVisible();
  await page.getByTestId("chat-input").fill("/help");
  await page.getByTestId("chat-input").press("Enter");
  await expect(page.getByTestId("slash-help")).toContainText("/explain");
});
