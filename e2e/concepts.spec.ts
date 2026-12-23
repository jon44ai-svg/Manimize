import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * /concepts gallery: paginated text cards (no canvas mounts in the
 * list), search + paper filter, and a #/c/<id> deep-linked scene view
 * with playback, sliders, explanation and citation. Assertions are
 * registry-size agnostic so they hold for the stub registry and the
 * 100-concept catalog alike. Screenshots land in
 * SCREENSHOT_DIR/concepts when set.
 */
const screenshotDir = join(
  process.env["SCREENSHOT_DIR"] ?? join("test-results", "screenshots"),
  "concepts",
);

function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}

async function totalConcepts(page: Page): Promise<number> {
  const text = await page.getByTestId("concepts-count").innerText();
  const match = /of (\d+) concepts/.exec(text);
  if (match === null) throw new Error(`unparseable concepts count: ${text}`);
  return Number(match[1]);
}

test("concepts gallery paginates cards without mounting a scene", async ({ page }) => {
  const consoleErrors = trackConsoleErrors(page);
  await page.goto("/concepts");
  await expect(page.getByRole("heading", { name: "Concept visualizations" })).toBeVisible();

  const total = await totalConcepts(page);
  expect(total).toBeGreaterThan(20);
  await expect(page.getByTestId("concept-card")).toHaveCount(20);
  // Lazy render: the list is text only, no stage/canvas anywhere.
  await expect(page.getByTestId("stage-canvas")).toHaveCount(0);

  await page.getByTestId("concepts-more").click();
  expect(await page.getByTestId("concept-card").count()).toBeGreaterThan(20);
  expect(consoleErrors).toEqual([]);
});

test("search and paper filter narrow the gallery", async ({ page }) => {
  const consoleErrors = trackConsoleErrors(page);
  await page.goto("/concepts");
  const total = await totalConcepts(page);

  await page.getByTestId("concepts-search").fill("zzz-no-such-concept");
  await expect(page.getByTestId("concepts-empty")).toBeVisible();
  await expect(page.getByTestId("concept-card")).toHaveCount(0);

  await page.getByTestId("concepts-search").fill("attention");
  expect(await page.getByTestId("concept-card").count()).toBeGreaterThan(0);
  expect(await totalConcepts(page)).toBeLessThan(total);

  await page.getByTestId("concepts-search").fill("");
  await page.getByTestId("concepts-paper-filter").click();
  await page.getByRole("option").nth(1).click();
  const filteredTotal = await totalConcepts(page);
  expect(filteredTotal).toBeGreaterThan(0);
  expect(filteredTotal).toBeLessThan(total);
  const arxivHrefs = await page
    .getByTestId("concept-card")
    .getByRole("link", { name: /arXiv:/ })
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(new Set(arxivHrefs).size).toBe(1);
  expect(consoleErrors).toEqual([]);
});

test("opening a concept renders one scene and deep-links by hash", async ({ page }) => {
  const consoleErrors = trackConsoleErrors(page);
  await page.goto("/concepts");
  await page.getByTestId("concept-open").first().click();

  await expect(page.getByTestId("concept-scene")).toBeVisible();
  await expect(page.getByTestId("stage-canvas")).toHaveCount(1);
  await expect(page.getByTestId("stage-canvas")).toBeVisible();
  await expect(page.getByTestId("concept-explanation")).not.toBeEmpty();
  await expect(page.getByTestId("concept-citation")).toContainText("arXiv:");
  expect(await page.locator('[data-testid^="param-"]').count()).toBeGreaterThan(0);
  expect(page.url()).toContain("#/c/");

  await page.getByTestId("play-pause").click();
  await expect(page.getByTestId("play-pause")).toHaveText("Play");

  // Deep link: a fresh load of the same URL lands on the scene.
  await page.reload();
  await expect(page.getByTestId("concept-scene")).toBeVisible();
  await expect(page.getByTestId("stage-canvas")).toBeVisible();

  await page.getByTestId("concept-back").click();
  await expect(page.getByTestId("concept-card").first()).toBeVisible();
  await expect(page.getByTestId("stage-canvas")).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
});

test("concepts gallery and scene fit a 390px phone", async ({ page }) => {
  const consoleErrors = trackConsoleErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/concepts");
  await expect(page.getByTestId("concept-card").first()).toBeVisible();
  const listOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(listOverflow).toBeLessThanOrEqual(1);

  mkdirSync(screenshotDir, { recursive: true });
  await page.screenshot({ path: join(screenshotDir, "concepts-mobile.png") });

  await page.getByTestId("concept-open").first().click();
  await expect(page.getByTestId("stage-canvas")).toBeVisible();
  await page.waitForTimeout(500);
  const sceneOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(sceneOverflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: join(screenshotDir, "concept-scene-mobile.png") });
  expect(consoleErrors).toEqual([]);
});
