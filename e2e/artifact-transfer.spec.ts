/** Artifact transfer + prompt UI e2e (wave3 stream D, phone 390x844). */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { artifactScreenshot, openArtifactStage } from "./artifact-helpers";
import { expectNoHorizontalOverflow } from "./mobile-layout";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

// Canvas stages + shared-VM contention make the 30s budget flaky here.
test.beforeEach(() => {
  test.setTimeout(120_000);
});

test("phone: export downloads .manimize.json; import preview adopt/cancel/invalid/drop", async ({
  page,
}) => {
  await openArtifactStage(page);

  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByTestId("artifact-export").tap();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    /^circles-explained-\d{4}-\d{2}-\d{2}\.manimize\.json$/,
  );
  await expect(page.getByTestId("artifact-status")).toContainText("Exported");
  const downloadPath = await download.path();
  if (downloadPath === null) throw new Error("download has no path");
  const exported: { artifact: { title: string; blocks: unknown[] } } = JSON.parse(
    readFileSync(downloadPath, "utf8"),
  );
  expect(exported.artifact.title).toBe("Circles, explained");
  expect(exported.artifact.blocks).toHaveLength(5);

  // Import the exported file with a new title: preview counts, then Adopt.
  exported.artifact.title = "Imported circles";
  await page.getByTestId("artifact-import-input").setInputFiles({
    name: "imported.manimize.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await expect(page.getByTestId("artifact-import-preview")).toBeVisible();
  await expect(page.getByTestId("artifact-import-counts")).toContainText(
    "2 diagrams · 3 text blocks",
  );
  await artifactScreenshot(page, "artifact-import-preview");
  await page.getByTestId("artifact-import-adopt").tap();
  await expect(page.getByTestId("artifact-import-preview")).toHaveCount(0);
  await expect(page.getByTestId("artifact-title")).toHaveValue("Imported circles");
  await expect(page.getByTestId("artifact-status")).toContainText("Imported artifact");

  // Cancel path leaves the artifact untouched and says so.
  await page.getByTestId("artifact-import-input").setInputFiles({
    name: "again.manimize.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await expect(page.getByTestId("artifact-import-preview")).toBeVisible();
  await page.getByTestId("artifact-import-cancel").tap();
  await expect(page.getByTestId("artifact-status")).toContainText("Import cancelled");
  await expect(page.getByTestId("artifact-title")).toHaveValue("Imported circles");

  // Invalid file: inline error, no modal, never silent.
  await page.getByTestId("artifact-import-input").setInputFiles({
    name: "broken.manimize.json",
    mimeType: "application/json",
    buffer: Buffer.from("this is not json"),
  });
  await expect(page.getByTestId("artifact-status")).toContainText("Import failed");
  await expect(page.getByTestId("artifact-import-preview")).toHaveCount(0);

  // Drag-drop onto the dropzone reaches the same preview.
  await page.evaluate((contents) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([contents], "dropped.manimize.json", { type: "application/json" }));
    const zone = document.querySelector('[data-testid="artifact-dropzone"]');
    zone?.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
  }, JSON.stringify(exported));
  await expect(page.getByTestId("artifact-import-preview")).toBeVisible();
  await page.getByTestId("artifact-import-cancel").tap();
  await expectNoHorizontalOverflow(page);
});

test("phone: conversation artifact by default; import adopts from the stage", async ({ page }) => {
  await page.goto("/chat?artifactSample=1");
  await page.getByTestId("nav-stage").tap();
  await expect(page.getByTestId("artifact-view")).toBeVisible();
  await expect(page.getByTestId("artifact-dropzone")).toBeVisible();
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByTestId("artifact-export").tap();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  if (downloadPath === null) throw new Error("download has no path");
  const exported: { artifact: { title: string } } = JSON.parse(readFileSync(downloadPath, "utf8"));
  exported.artifact.title = "Adopted from file";
  await page.getByTestId("artifact-import-input").setInputFiles({
    name: "adopted.manimize.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await expect(page.getByTestId("artifact-import-counts")).toContainText(
    "2 diagrams · 3 text blocks",
  );
  await page.getByTestId("artifact-import-adopt").tap();
  await expect(page.getByTestId("artifact-title")).toHaveValue("Adopted from file");
  await expectNoHorizontalOverflow(page);
});

test("phone: custom prompt persists in Settings; inspector lists prompt layers", async ({
  page,
}) => {
  await page.goto("/chat?artifactSample=1");
  await page.getByTestId("nav-settings").tap();
  await expect(page.getByTestId("custom-prompt-settings")).toBeVisible();
  await page.getByTestId("custom-user-prompt").fill("Always use SI units.");
  await artifactScreenshot(page, "artifact-settings");

  await page.reload();
  await page.getByTestId("nav-settings").tap();
  await expect(page.getByTestId("custom-user-prompt")).toHaveValue("Always use SI units.");

  await page.getByTestId("nav-inspector").tap();
  await expect(page.getByTestId("prompt-layers")).toBeVisible();
  const layerNames = await page
    .locator('[data-testid="prompt-layer"]')
    .evaluateAll((elements) => elements.map((element) => element.getAttribute("data-layer-name")));
  expect(layerNames).toEqual([
    "System prompt",
    "Your custom prompt",
    "Artifact prompt",
    "Conversation context",
  ]);
  const customLayer = page.locator('[data-layer-name="Your custom prompt"]');
  await expect(customLayer).toContainText("chars");
  await expect(customLayer).toContainText("Always use SI units.");
  const artifactLayer = page.locator('[data-layer-name="Artifact prompt"]');
  await expect(artifactLayer).toContainText("label the radius");
  await expectNoHorizontalOverflow(page);
  await artifactScreenshot(page, "artifact-inspector");
});
