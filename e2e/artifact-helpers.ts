/**
 * Shared artifact e2e plumbing (wave3 stream D). The sample artifact is
 * gated behind ?artifactSample=1 (dev/e2e fixture in the adapter;
 * production conversations have no artifact until stream C lands).
 * Screenshots land in $ARTIFACT_SCREENSHOT_DIR when set (delivery
 * folder), else test-results/artifact-screenshots.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

const SCREENSHOT_DIR =
  process.env["ARTIFACT_SCREENSHOT_DIR"] ?? "test-results/artifact-screenshots";

export async function artifactScreenshot(page: Page, name: string): Promise<void> {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(SCREENSHOT_DIR, `${name}.png`), timeout: 60_000 });
}

export async function openArtifactStage(page: Page): Promise<void> {
  await page.goto("/chat?artifactSample=1");
  await page.getByTestId("nav-stage").tap();
  await expect(page.getByTestId("artifact-view")).toBeVisible({ timeout: 30_000 });
}

export async function blockOrder(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll("[data-artifact-block]")).map(
      (element) => element.getAttribute("data-artifact-block") ?? "",
    ),
  );
}
