/**
 * Shared M3 export e2e plumbing against the frozen Stream F contract
 * (export-open / export-panel / export-* controls). Scenes/exports
 * stay tiny (1s trim), timeouts generous: screenshot-class work times
 * out under parallel VM workers but passes solo/CI.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { expectScene, openChat, sendPrompt, startMock, type MockHandle } from "./mock-chat";

export const EXPORT_TIMEOUT_MS = 240_000;
export const TRIM_SECONDS = 1;

/** Per-spec mock lifecycle; distinct port base per spec file. */
export function useMock(portBase: number): { readonly port: () => number } {
  let mock: MockHandle | undefined;
  test.beforeAll(async ({}, testInfo) => {
    mock = await startMock(portBase + testInfo.workerIndex);
  });
  test.afterAll(() => {
    mock?.stop();
  });
  return {
    port: () => {
      if (mock === undefined) throw new Error("mock not started");
      return mock.port;
    },
  };
}

export async function generatePendulum(page: Page, mockPort: number): Promise<void> {
  await openChat(page, mockPort);
  await sendPrompt(page, "Show a pendulum with a length slider");
  await expectScene(page, /pendulum/i);
}

export async function openExportPanel(page: Page): Promise<void> {
  await page.getByTestId("export-open").click();
  await expect(page.getByTestId("export-panel")).toBeVisible({ timeout: 15_000 });
}

/** Controls are app Picker buttons or <input>; pick by label match. */
export async function setControl(page: Page, testId: string, value: string): Promise<void> {
  const control = page.getByTestId(testId);
  const tag = await control.evaluate((element) => element.tagName);
  if (tag === "INPUT") {
    await control.fill(value);
    return;
  }
  await control.click();
  const options = page.getByRole("option");
  const count = await options.count();
  let fallback: number | null = null;
  for (let index = 0; index < count; index++) {
    const text = (await options.nth(index).innerText()).replace(/^✓\s*/, "").trim();
    if (text.toLowerCase() === value.toLowerCase()) {
      await options.nth(index).click();
      return;
    }
    if (fallback === null && text.toLowerCase().includes(value.toLowerCase())) {
      fallback = index;
    }
  }
  if (fallback === null) throw new Error(`no picker option matching ${value} for ${testId}`);
  await options.nth(fallback).click();
}

export interface ExportSettings {
  readonly format: "mp4" | "gif" | "png";
  readonly preset: string;
  readonly aspect: string;
  readonly fps: string;
}

export async function configureExport(page: Page, settings: ExportSettings): Promise<void> {
  await setControl(page, "export-format", settings.format);
  await setControl(page, "export-preset", settings.preset);
  await setControl(page, "export-aspect", settings.aspect);
  if (settings.format !== "png") {
    await setControl(page, "export-fps", settings.fps);
    await setControl(page, "export-trim-start", "0");
    await setControl(page, "export-trim-end", String(TRIM_SECONDS));
  }
}

/** Start export, wait for completion, capture the download bytes. */
export async function runExport(page: Page, fileName: string): Promise<Buffer> {
  const progress = page.getByTestId("export-progress");
  const downloadButton = page.getByTestId("export-download");
  await page.getByTestId("export-start").click();
  // Repeat exports: a stale download control from the previous run
  // must not be captured. Wait for progress, or the control to
  // disable/hide, before trusting it again (best effort: a 1s export
  // may finish before either is painted).
  await expect
    .poll(
      async () =>
        (await progress.isVisible().catch(() => false)) ||
        !(await downloadButton.isEnabled().catch(() => false)),
      { timeout: 10_000 },
    )
    .toBe(true)
    .catch(() => undefined);
  await expect(downloadButton).toBeVisible({ timeout: 180_000 });
  await expect(downloadButton).toBeEnabled({ timeout: 30_000 });
  const downloadPromise = page.waitForEvent("download", { timeout: 60_000 });
  await downloadButton.click();
  const download = await downloadPromise;
  mkdirSync(join("test-results", "export"), { recursive: true });
  const path = join("test-results", "export", fileName);
  await download.saveAs(path);
  return readFileSync(path);
}

export const SMALL_GIF: ExportSettings = {
  format: "gif",
  preset: "720p",
  aspect: "16:9",
  fps: "30",
};
