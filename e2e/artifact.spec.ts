/**
 * Artifact view e2e (wave3 stream D, phone 390x844 + 412 width check):
 * rendering, jump nav, reorder/edit/rename/add/remove, overflow.
 * Transfer + settings/inspector live in artifact-transfer.spec.ts.
 */
import { expect, test } from "@playwright/test";
import { artifactScreenshot, blockOrder, openArtifactStage } from "./artifact-helpers";
import { expectNoHorizontalOverflow } from "./mobile-layout";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

// Canvas stages + parallel-stream CPU contention on the shared VM make
// the default 30s budget flaky here (observed 2026-12-20).
test.beforeEach(() => {
  test.setTimeout(120_000);
});

test("phone: artifact view renders 2 diagrams + text, jump nav, no overflow", async ({ page }) => {
  await openArtifactStage(page);
  await expect(page.getByTestId("artifact-title")).toHaveValue("Circles, explained");
  await expect(page.locator('[data-kind="diagram"]')).toHaveCount(2);
  await expect(page.locator('[data-kind="text"]')).toHaveCount(3);
  // Near-viewport diagrams mount the full stage (canvas + sliders +
  // tempo + export); far ones hold a placeholder so their renderers
  // do not run offscreen.
  await expect(
    page.locator('[data-testid="artifact-block-sample-diagram-circle"] canvas'),
  ).toHaveCount(1);
  await expect(page.getByTestId("artifact-jump-nav")).toBeVisible();
  await expect(page.getByTestId("artifact-jump-sample-diagram-orbit")).toHaveText("Orbit radius");
  // Markdown + KaTeX rendered in text blocks.
  await expect(page.locator('[data-testid="artifact-view"] .katex').first()).toBeVisible();
  await expect(page.getByTestId("artifact-prompt-input")).toHaveValue(/label the radius/);
  await expectNoHorizontalOverflow(page);
  await artifactScreenshot(page, "artifact-view");

  // Jump nav scrolls the second diagram into the viewport.
  await page.getByTestId("artifact-jump-sample-diagram-orbit").tap();
  await expect
    .poll(async () => {
      const box = await page.getByTestId("artifact-block-sample-diagram-orbit").boundingBox();
      return box !== null && box.y >= 0 && box.y < 844;
    })
    .toBe(true);
  // The second diagram's stage mounts as it approaches the viewport.
  await expect(
    page.locator('[data-testid="artifact-block-sample-diagram-orbit"] canvas'),
  ).toHaveCount(1);
  await artifactScreenshot(page, "artifact-diagram");

  // 412px width (Jo's realme class) also has no horizontal overflow.
  await page.setViewportSize({ width: 412, height: 915 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectNoHorizontalOverflow(page);
});

test("phone: reorder, edit text, rename diagram, add/remove blocks", async ({ page }) => {
  await openArtifactStage(page);
  expect(await blockOrder(page)).toEqual([
    "sample-intro",
    "sample-diagram-circle",
    "sample-middle",
    "sample-diagram-orbit",
    "sample-outro",
  ]);

  await page.getByTestId("artifact-block-down-sample-intro").tap();
  expect((await blockOrder(page)).slice(0, 2)).toEqual(["sample-diagram-circle", "sample-intro"]);
  await page.getByTestId("artifact-block-up-sample-intro").tap();
  expect((await blockOrder(page))[0]).toBe("sample-intro");

  // Edit a text block (markdown re-renders after Done).
  await page.getByTestId("artifact-text-edit-sample-intro").tap();
  await page
    .getByTestId("artifact-text-input-sample-intro")
    .fill("Edited **note** with $x^2$ math.");
  await page.getByTestId("artifact-text-save-sample-intro").tap();
  await expect(page.getByTestId("artifact-block-sample-intro")).toContainText("Edited note");

  // Rename a diagram: card label, stage title and jump nav follow.
  const rename = page.getByTestId("artifact-diagram-title-sample-diagram-circle");
  await rename.fill("Renamed circle");
  await rename.press("Enter");
  await expect(page.getByTestId("artifact-jump-sample-diagram-circle")).toHaveText(
    "Renamed circle",
  );

  // Artifact title + prompt edits stick in the view.
  await page.getByTestId("artifact-title").fill("Circles, edited");
  await expect(page.getByTestId("artifact-title")).toHaveValue("Circles, edited");
  await page.getByTestId("artifact-prompt-input").fill("Be visual, label everything.");
  await expect(page.getByTestId("artifact-prompt-input")).toHaveValue(
    "Be visual, label everything.",
  );

  // Add then remove a text block.
  await page.getByTestId("artifact-add-text").tap();
  await expect(page.locator('[data-kind="text"]')).toHaveCount(4);
  const order = await blockOrder(page);
  const addedId = order[order.length - 1];
  if (addedId === undefined) throw new Error("expected an added block");
  await page.getByTestId(`artifact-block-remove-${addedId}`).tap();
  await expect(page.locator('[data-kind="text"]')).toHaveCount(3);
  await expect(page.getByTestId("artifact-status")).toContainText("Block removed");
  await expectNoHorizontalOverflow(page);
});
