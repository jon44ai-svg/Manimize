/**
 * Wave 4 stream D: every export is a real download — Playwright
 * download-event assertions (dated title filename + non-empty bytes)
 * for media (primary Download auto-saves), manifest, artifact and
 * logs, plus share-link copy and a phone-viewport pass. Screenshots
 * land in $EXPORT_SCREENSHOT_DIR when set (delivery folder), else
 * test-results/export-screenshots.
 */
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Download, type Page } from "@playwright/test";
import {
  configureExport,
  EXPORT_TIMEOUT_MS,
  generatePendulum,
  openExportPanel,
  SMALL_GIF,
  useMock,
} from "./export-helpers";

const mock = useMock(8899);
const SCREENSHOT_DIR = process.env["EXPORT_SCREENSHOT_DIR"] ?? "test-results/export-screenshots";
const DATED = String.raw`-\d{4}-\d{2}-\d{2}`;

async function panelScreenshot(page: Page, name: string): Promise<void> {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(SCREENSHOT_DIR, `${name}.png`), timeout: 60_000 });
}

/** Assert suggested filename shape and non-empty downloaded bytes. */
async function expectDownload(download: Download, pattern: RegExp): Promise<void> {
  expect(download.suggestedFilename()).toMatch(pattern);
  const path = await download.path();
  if (path === null) throw new Error("download has no path");
  expect(statSync(path).size).toBeGreaterThan(0);
}

test.beforeEach(() => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
});

test("png: primary Download encodes, auto-saves dated file, toasts", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await configureExport(page, { format: "png", preset: "720p", aspect: "16:9", fps: "30" });
  // Narration stub on this branch: toggle present but honestly off.
  await expect(page.getByTestId("export-narration")).toBeDisabled();
  await expect(page.getByTestId("export-panel")).toContainText("unavailable for this scene");
  await panelScreenshot(page, "export-panel");
  const downloadPromise = page.waitForEvent("download", { timeout: 120_000 });
  await page.getByTestId("export-start").click();
  await expectDownload(await downloadPromise, new RegExp(`^pendulum-mock${DATED}\\.png$`));
  await expect(page.locator(".toast")).toContainText(/Saved pendulum-.*\.png/, {
    timeout: 15_000,
  });
});

test("gif + manifest: dated downloads, non-empty", async ({ page }) => {
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await configureExport(page, SMALL_GIF);
  const gifPromise = page.waitForEvent("download", { timeout: 180_000 });
  await page.getByTestId("export-start").click();
  await expectDownload(await gifPromise, new RegExp(`^pendulum-mock${DATED}\\.gif$`));
  const manifestPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByTestId("export-manifest-download").click();
  await expectDownload(
    await manifestPromise,
    new RegExp(`^pendulum-mock${DATED}\\.gif\\.manifest\\.json$`),
  );
});

test("share link: copy lands on clipboard and in the fallback input", async ({ page }) => {
  await page
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://127.0.0.1:4173" });
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await page.getByTestId("share-link-copy").click();
  await expect(page.getByTestId("share-link-url")).toBeVisible({ timeout: 15_000 });
  const inputValue = await page.getByTestId("share-link-url").inputValue();
  expect(inputValue).toContain("#");
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toBe(inputValue);
  await expect(page.locator(".toast")).toContainText("Share link copied.");
});

test("artifact: dated .manimize.json download, non-empty", async ({ page }) => {
  await page.goto("/chat?artifactSample=1");
  // Desktop stage slot is always visible (bottom nav is phone-only).
  await expect(page.getByTestId("artifact-view")).toBeVisible({ timeout: 30_000 });
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByTestId("artifact-export").click();
  await expectDownload(
    await downloadPromise,
    new RegExp(`^circles-explained${DATED}\\.manimize\\.json$`),
  );
});

test("logs: dated download from inspector, non-empty, toast", async ({ page }) => {
  await generatePendulum(page, mock.port());
  await page.getByTestId("inspector-open").click();
  await expect(page.getByTestId("logs-panel")).toBeVisible({ timeout: 15_000 });
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByTestId("logs-download").click();
  await expectDownload(await downloadPromise, new RegExp(`^manimize-logs${DATED}\\.json$`));
  await expect(page.locator(".toast")).toContainText(/Saved manimize-logs-.*\.json/);
});

test("phone viewport: panel fits, png downloads", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await configureExport(page, { format: "png", preset: "720p", aspect: "16:9", fps: "30" });
  await panelScreenshot(page, "export-panel-phone");
  const downloadPromise = page.waitForEvent("download", { timeout: 120_000 });
  await page.getByTestId("export-start").click();
  await expectDownload(await downloadPromise, new RegExp(`^pendulum-mock${DATED}\\.png$`));
});
