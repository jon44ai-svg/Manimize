import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

/**
 * Per-template route smoke + actual-footage screenshots.
 * Screenshots land in SCREENSHOT_DIR when set (release/deliverable runs),
 * else test-results/screenshots (CI). Frames are real app renders:
 * pause, seek to mid-timeline, capture.
 */
const TEMPLATE_IDS = [
  "function-plot",
  "derivative-tangent",
  "integral-area",
  "vector-field",
  "pendulum",
  "projectile",
  "wave-interference",
  "sorting-bars",
  "binary-search",
  "matrix-transform-3d",
] as const;

const screenshotDir = process.env["SCREENSHOT_DIR"] ?? join("test-results", "screenshots");

test.describe("template routes", () => {
  for (const id of TEMPLATE_IDS) {
    test(`${id} renders with controls, KaTeX labels and no console errors`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      page.on("pageerror", (error) => consoleErrors.push(String(error)));

      await page.goto(`/scene/${id}`);
      await expect(page.getByTestId("app-root")).toBeVisible();
      const canvas = page.getByTestId("stage-canvas");
      await expect(canvas).toBeVisible();
      const box = await canvas.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(0);
      expect(box?.height ?? 0).toBeGreaterThan(0);

      // Backend actually picked: Three/WebGL2 for the 3D template,
      // Canvas2D for everything else — never a silent fallback.
      const backend = page.getByTestId("render-backend");
      await expect(backend).toHaveAttribute(
        "data-backend",
        id === "matrix-transform-3d" ? /webgl2|webgpu|three/ : "canvas2d",
      );
      await expect(page.getByTestId("tex-labels")).not.toBeEmpty();
      await expect(page.getByTestId("fps")).toContainText("fps");

      // Pause + seek to mid-timeline for a deterministic-ish frame.
      await page.getByTestId("play-pause").click();
      await expect(page.getByTestId("play-pause")).toHaveText("Play");
      const seek = page.getByTestId("seek");
      const duration = Number(await seek.getAttribute("max"));
      await seek.fill(String(duration / 2));
      await page.waitForTimeout(150);

      mkdirSync(screenshotDir, { recursive: true });
      await page.screenshot({ path: join(screenshotDir, `${id}.png`), fullPage: true });
      expect(consoleErrors).toEqual([]);
    });
  }

  test("parameter slider changes the scene and its KaTeX label", async ({ page }) => {
    await page.goto("/scene/pendulum");
    const slider = page.getByTestId("param-length");
    await expect(slider).toBeVisible();
    const labelBefore = await page.getByTestId("tex-labels").innerText();
    await slider.fill("3.6");
    await expect(slider).toHaveValue("3.6");
    await expect.poll(async () => page.getByTestId("tex-labels").innerText()).not.toBe(labelBefore);
    await expect(page.getByTestId("stage-canvas")).toBeVisible();
  });

  test("play/pause toggles playback", async ({ page }) => {
    await page.goto("/scene/function-plot");
    const button = page.getByTestId("play-pause");
    await expect(button).toHaveText("Pause");
    await button.click();
    await expect(button).toHaveText("Play");
    await button.click();
    await expect(button).toHaveText("Pause");
  });
});
