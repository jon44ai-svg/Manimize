/**
 * M3 share-link e2e (frozen Stream F contract): copy link from the
 * export panel, round-trip in a fresh context, tampered-link error,
 * and no-secrets in share payload / export downloads. The exact hash
 * payload format is Stream F's (docs/SHARE.md); tests read the copied
 * link rather than assuming its encoding.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Download, type Page } from "@playwright/test";
import {
  configureExport,
  EXPORT_TIMEOUT_MS,
  generatePendulum,
  openExportPanel,
  runExport,
  SMALL_GIF,
  useMock,
} from "./export-helpers";
import { reveal } from "./mock-chat";

const mock = useMock(9099);
const FAKE_KEY = "sk-test-fake-key-12345";

async function grantClipboard(page: Page): Promise<void> {
  await page
    .context()
    .grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://127.0.0.1:4173" });
}

/** Copy via export-share/share-link-copy; clipboard first, input fallback. */
async function copyShareLink(page: Page): Promise<string> {
  await openExportPanel(page);
  const shareButton = page.getByTestId("export-share");
  if (await shareButton.isVisible().catch(() => false)) await shareButton.click();
  await page.getByTestId("share-link-copy").click();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
  if (clipboard.includes("#")) return clipboard;
  const input = page.getByTestId("export-panel").locator("input").first();
  const value = await input.inputValue().catch(() => "");
  if (value.includes("#")) return value;
  throw new Error("share link not found in clipboard or panel input");
}

async function expectSharedScene(page: Page): Promise<void> {
  // Share landing (docs/SHARE.md): shared scene on the real stage with
  // open-in-chat adoption; no inspector on this page by design.
  await expect(page.getByTestId("share-page")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("scene-title")).toHaveText(/pendulum/i, { timeout: 20_000 });
  await expect(page.getByTestId("share-open-in-chat")).toBeVisible();
}

test("share round-trip: copied link reproduces the scene in a fresh context", async ({
  page,
  browser,
}) => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
  await grantClipboard(page);
  await generatePendulum(page, mock.port());
  const link = await copyShareLink(page);
  const parsed = new URL(link);
  expect(parsed.hash.length).toBeGreaterThan(10);

  const fresh = await browser.newContext();
  const shared = await fresh.newPage();
  await shared.goto(link);
  await expectSharedScene(shared);
  await fresh.close();
});

test("tampered share link shows a friendly error and the app still loads", async ({
  page,
  browser,
}) => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
  await grantClipboard(page);
  await generatePendulum(page, mock.port());
  const link = await copyShareLink(page);
  const parsed = new URL(link);
  const payload = parsed.hash.slice(1);
  const middle = Math.floor(payload.length / 2);
  const flipped = payload[middle] === "A" ? "B" : "A";
  parsed.hash = payload.slice(0, middle) + flipped + payload.slice(middle + 1);

  const fresh = await browser.newContext();
  const shared = await fresh.newPage();
  const pageErrors: string[] = [];
  shared.on("pageerror", (error) => pageErrors.push(String(error)));
  await shared.goto(parsed.toString());
  await expect(shared.locator("body")).toContainText(
    /invalid|corrupt|broken|expired|damaged|share link/i,
    { timeout: 20_000 },
  );
  await expect(shared.getByTestId("chat-page").or(shared.getByTestId("app-root"))).toBeVisible({
    timeout: 20_000,
  });
  expect(pageErrors).toEqual([]);
  await fresh.close();
});

test("no secrets in share payload or export downloads", async ({ page }) => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
  await grantClipboard(page);
  await generatePendulum(page, mock.port());
  await reveal(page, "settings-open", /settings/i);
  await page.getByTestId("settings-open").click();
  await page.getByTestId("api-key-input").fill(FAKE_KEY);

  const link = await copyShareLink(page);
  const payload = new URL(link).hash.slice(1);
  const decodedSegments = payload
    .split(/[^A-Za-z0-9_-]+/)
    .filter((segment) => segment.length >= 8)
    .map((segment) => Buffer.from(segment, "base64url").toString("utf8"));
  const payloadText = [link, decodeURIComponent(payload), ...decodedSegments].join("\n");
  expect(payloadText).not.toContain(FAKE_KEY);
  expect(payloadText).not.toContain("apiKey");
  expect(decodedSegments.join("\n")).not.toContain("sk-");

  // Every download the export flow produces (media + manifest if the
  // UI emits one) must be secret-free.
  const downloads: Download[] = [];
  page.on("download", (download) => downloads.push(download));
  await configureExport(page, SMALL_GIF);
  await runExport(page, "no-secrets.gif");
  const manifestButton = page.getByRole("button", { name: /manifest/i }).first();
  if (await manifestButton.isVisible().catch(() => false)) {
    const manifestPromise = page.waitForEvent("download", { timeout: 30_000 });
    await manifestButton.click();
    await manifestPromise;
  }
  expect(downloads.length).toBeGreaterThan(0);
  for (const download of downloads) {
    const path = await download.path();
    if (path === null) throw new Error("download has no path");
    const text = readFileSync(path).toString("latin1");
    expect(text).not.toContain(FAKE_KEY);
    expect(text).not.toContain("apiKey");
    expect(text).not.toContain("sk-");
  }
});
