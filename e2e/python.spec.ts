/**
 * M4 python escape hatch e2e: real Pyodide worker in headless Chromium.
 * Mock LLM returns python envelopes (scripts/mock-envelope.ts); the shim
 * scene must compile to IR through the sandbox, Pyodide assets must be
 * self-hosted and lazy (no /pyodide/ request before a python turn), and
 * an escape attempt (import os + open) must be denied and repaired.
 */
import { expect, test, type Page } from "@playwright/test";
import { expectScene, openChat, reveal, sendPrompt, startMock, type MockHandle } from "./mock-chat";

let mock: MockHandle;

test.beforeAll(async ({}, testInfo) => {
  mock = await startMock(8999 + testInfo.workerIndex);
});

test.afterAll(() => {
  mock.stop();
});

function trackPyodideRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/pyodide/")) urls.push(request.url());
  });
  return urls;
}

test("python envelope runs the shim in the Pyodide worker, lazily", async ({ page }) => {
  test.setTimeout(120_000);
  const pyodideRequests = trackPyodideRequests(page);
  await openChat(page, mock.port);
  await sendPrompt(page, "Plot a sine wave");
  await expectScene(page, /sine/i);
  // Lazy-load contract: no Pyodide asset fetched for a scene turn.
  expect(pyodideRequests).toEqual([]);

  await sendPrompt(page, "Use python to draw a sine scene with a frequency slider");
  await expect(page.getByTestId("python-run-status")).toContainText("Python ran OK", {
    timeout: 90_000,
  });
  await expect(page.getByTestId("scene-title")).toHaveText(/Python Sine/i, { timeout: 20_000 });
  await expect(page.getByTestId("python-code-card")).toContainText("class PythonSine");
  // Self-hosted assets were fetched from this origin, not a CDN.
  expect(pyodideRequests.length).toBeGreaterThan(0);
  expect(pyodideRequests.every((url) => url.startsWith("http://127.0.0.1:4173/pyodide/"))).toBe(
    true,
  );
});

test("python escape attempt is denied in the browser and repaired", async ({ page }) => {
  test.setTimeout(120_000);
  await openChat(page, mock.port);
  await sendPrompt(page, "Use python escape to read a file");
  await expect(page.getByTestId("python-run-status")).toContainText("Python failed", {
    timeout: 90_000,
  });
  // Repair loop falls back to a scene envelope; no file content leaked.
  await expectScene(page, /sine/i);
  await expect(page.getByTestId("chat-messages")).not.toContainText("root:");
});

test("phone viewport: python scene runs and card is readable", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openChat(page, mock.port);
  await sendPrompt(page, "Use python to draw a sine scene");
  await expect(page.getByTestId("python-run-status")).toContainText("Python ran OK", {
    timeout: 90_000,
  });
  await reveal(page, "python-code-card", /chat/i);
});
