import { expect, test } from "@playwright/test";
import { PHONE_WIDTH, boxOf, expectNoHorizontalOverflow } from "./mobile-layout";

/**
 * Stage at phone width (390x844): KaTeX tex labels scale with the stage
 * and stay inside it, and the controls row (Pause, seek, time, backend,
 * fps) never clips off the right edge. Regression for Jo's Attention
 * screenshot (2026-12-19), where desktop-sized tex overflowed the stage
 * onto the controls and "canvas2d" was cut off. Sampled across paper
 * scenes with long formulas plus plain templates, not just Attention.
 */
test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

const SCENE_IDS = [
  "paper-attention",
  "paper-flashattention",
  "paper-scaling",
  "paper-diffusion",
  "paper-deepseek-r1",
  "derivative-tangent",
  "vector-field",
] as const;

for (const id of SCENE_IDS) {
  test(`${id} at 390x844: tex inside stage, controls inside viewport`, async ({ page }) => {
    await page.goto(`/scene/${id}`);
    await expect(page.getByTestId("stage-canvas")).toBeVisible();
    await expect(page.getByTestId("tex-labels")).not.toBeEmpty();
    await expect(page.getByTestId("render-backend")).not.toHaveText("…");

    const frame = await boxOf(page.getByTestId("stage-frame"));
    const overlay = page.getByTestId("tex-labels");
    const overlayBox = await boxOf(overlay);
    expect(overlayBox.x).toBeGreaterThanOrEqual(frame.x - 1);
    expect(overlayBox.y).toBeGreaterThanOrEqual(frame.y - 1);
    expect(overlayBox.x + overlayBox.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
    expect(overlayBox.y + overlayBox.height).toBeLessThanOrEqual(frame.y + frame.height + 1);

    // Every label's rendered content fits the overlay box — no KaTeX
    // nowrap spill past the stage edge, horizontally or vertically.
    const labelOverflow = await overlay.evaluate((element) => {
      const labels = Array.from(element.children);
      return labels.map((label) => ({
        scrollWidth: label.scrollWidth,
        clientWidth: label.clientWidth,
      }));
    });
    for (const label of labelOverflow) {
      expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth + 1);
    }
    const overlayScroll = await overlay.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(overlayScroll.scrollWidth).toBeLessThanOrEqual(overlayScroll.clientWidth + 1);
    expect(overlayScroll.scrollHeight).toBeLessThanOrEqual(overlayScroll.clientHeight + 1);

    // Controls row wraps within the viewport; backend/time never clip.
    for (const testId of ["play-pause", "seek", "stage-time", "render-backend", "fps"]) {
      const box = await boxOf(page.getByTestId(testId));
      expect(box.x, testId).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, testId).toBeLessThanOrEqual(PHONE_WIDTH);
    }
    await expect(page.getByTestId("render-backend")).toBeVisible();

    await expectNoHorizontalOverflow(page);
  });
}
