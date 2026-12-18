import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

/**
 * POC paper visualizations: /papers gallery lists all 10 papers, each
 * scene route renders on Canvas2D with controls + KaTeX labels and no
 * console errors. Screenshots (actual footage) land in
 * SCREENSHOT_DIR/papers when set, else test-results/screenshots/papers.
 */
const PAPER_IDS = [
  "paper-attention",
  "paper-wan",
  "paper-qwen4",
  "paper-riemann",
  "paper-diffusion",
  "paper-flashattention",
  "paper-lora",
  "paper-mamba",
  "paper-deepseek-r1",
  "paper-scaling",
] as const;

const screenshotDir = join(
  process.env["SCREENSHOT_DIR"] ?? join("test-results", "screenshots"),
  "papers",
);

test("papers gallery lists all 10 papers with arXiv links", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  await page.goto("/papers");
  await expect(page.getByRole("heading", { name: "Research paper POCs" })).toBeVisible();
  await expect(page.getByTestId("paper-card")).toHaveCount(10);
  await expect(page.getByRole("link", { name: /arXiv:/ })).toHaveCount(10);
  expect(consoleErrors).toEqual([]);
});

test.describe("paper scenes", () => {
  for (const id of PAPER_IDS) {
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
      await expect(page.getByTestId("render-backend")).toHaveAttribute("data-backend", "canvas2d");
      await expect(page.getByTestId("tex-labels")).not.toBeEmpty();
      await expect(page.getByTestId("fps")).toContainText("fps");

      await page.getByTestId("play-pause").click();
      await expect(page.getByTestId("play-pause")).toHaveText("Play");
      const seek = page.getByTestId("seek");
      const duration = Number(await seek.getAttribute("max"));
      await seek.fill(String(duration * 0.6));
      await page.waitForTimeout(200);

      mkdirSync(screenshotDir, { recursive: true });
      await page.screenshot({ path: join(screenshotDir, `${id}.png`), fullPage: true });
      expect(consoleErrors).toEqual([]);
    });
  }
});
