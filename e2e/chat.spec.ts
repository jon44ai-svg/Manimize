/**
 * Chat e2e (desktop) against the deterministic mock LLM: prompt -> scene,
 * patch edit, settings/key entry, inspector + decision log, cancel.
 * Mock server is spawned per worker (e2e/mock-chat.ts); no config change.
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

let mock: MockHandle;

test.beforeAll(async ({}, testInfo) => {
  mock = await startMock(8799 + testInfo.workerIndex);
});

test.afterAll(() => {
  mock.stop();
});

test("prompt generates a pendulum scene with inspector and decision log", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  await openChat(page, mock.port);
  await sendPrompt(page, "Show a pendulum with a length slider");
  await expectScene(page, /pendulum/i);
  await expect(page.getByTestId("chat-messages")).toContainText(/pendulum/i);

  await reveal(page, "inspector-json", /inspector/i);
  await expect(page.getByTestId("inspector-json")).toContainText("mock-pendulum");
  await reveal(page, "decision-log", /inspector|decision/i);
  await expect(page.getByTestId("decision-log")).not.toBeEmpty();

  await screenshot(page, "desktop");
  expect(consoleErrors).toEqual([]);
});

test("patch prompt edits the current scene", async ({ page }) => {
  await openChat(page, mock.port);
  await sendPrompt(page, "Plot a sine wave");
  await expectScene(page, /sine/i);

  await sendPrompt(page, "Make it red");
  await reveal(page, "inspector-json", /inspector/i);
  await expect(page.getByTestId("inspector-json")).toContainText("#450a0a", { timeout: 20_000 });
  await expect(page.getByTestId("scene-title")).toHaveText(/sine/i);
  await expect(page.getByTestId("undo")).toBeVisible();
  await expect(page.getByTestId("redo")).toBeVisible();
});

test("settings accept provider, model and key entry", async ({ page }) => {
  await openChat(page, mock.port);
  await reveal(page, "settings-open", /settings/i);
  await page.getByTestId("settings-open").click();

  await expect(page.getByTestId("provider-select")).toBeVisible();
  await page.getByTestId("model-input").fill("mock-1");
  await page.getByTestId("api-key-input").fill("mock-key-not-real");
  await expect(page.getByTestId("api-key-input")).toHaveValue("mock-key-not-real");
  const remember = page.getByTestId("remember-key");
  if (
    (await remember.isVisible().catch(() => false)) &&
    (await remember.getAttribute("aria-checked")) !== "true"
  ) {
    await remember.click();
  }
  await expect(page.getByTestId("decision-settings")).toBeVisible();
});

test("cancel stops a slow generation", async ({ page }) => {
  await openChat(page, mock.port);
  await sendPrompt(page, "Show a slow pendulum scene");
  const cancel = page.getByTestId("composer-cancel");
  await expect(cancel).toBeVisible({ timeout: 10_000 });
  await cancel.click();
  await expect(page.getByTestId("chat-messages")).toContainText(/cancelled/i, {
    timeout: 20_000,
  });
  await page.getByTestId("chat-input").fill("Plot a sine wave");
  await expect(page.getByTestId("chat-send")).toBeEnabled({ timeout: 20_000 });
});

test("generic provider 400 degrades structured mode and still generates", async ({ page }) => {
  // Jo 2026-12-19: OpenRouter + google/gemini-helium returned a generic
  // HTTP 400 "Provider returned error" and the turn died. The mock model
  // mock-reject-structured reproduces that shape (detail only in
  // error.metadata); the client must walk json-schema -> json-object ->
  // prompt-only and land the scene with no error shown.
  await openChat(page, mock.port);
  await reveal(page, "settings-open", /settings/i);
  await page.getByTestId("settings-open").click();
  await page.getByTestId("model-input").fill("mock-reject-structured");

  await sendPrompt(page, "Show a pendulum with a length slider");
  await expectScene(page, /pendulum/i);
  await expect(page.getByTestId("chat-messages")).not.toContainText(/HTTP 400/);
});
