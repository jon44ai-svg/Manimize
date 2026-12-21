/**
 * Landscape phone layout (wave4 stream A): 844x390 / 915x412 split
 * chat|stage + side rail, two-column settings/inspector, artifact
 * reading columns, fullscreen stage, keyboard-shrunk shell, no
 * horizontal overflow. Portrait test guards the unchanged layout.
 * Screenshots to ~/workspace/your_files/manimize/wave4/ only when
 * MANIMIZE_WAVE4_SHOTS=1 (CI must not write outside the repo).
 */
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { boxOf, expectNoViewportOverflow, expectTwoColumnSpread } from "./mobile-layout";
import { expectScene, openChat, sendPrompt, startMock, type MockHandle } from "./mock-chat";

const SHOT_DIR =
  process.env["MANIMIZE_WAVE4_SHOTS"] === "1" ? "../../your_files/manimize/wave4" : null;

async function shot(page: Page, name: string): Promise<void> {
  // One canonical size per shot: 844 landscape, 390 portrait.
  const width = page.viewportSize()?.width ?? 0;
  if (SHOT_DIR === null || (width !== 844 && width !== 390)) return;
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: `${SHOT_DIR}/${name}.png` });
}

test.beforeEach(() => test.setTimeout(90_000));
let mock: MockHandle;
test.beforeAll(async ({}, testInfo) => {
  mock = await startMock(9199 + testInfo.workerIndex);
});
test.afterAll(() => mock.stop());

for (const viewport of [
  { width: 844, height: 390 },
  { width: 915, height: 412 },
]) {
  test.describe(`landscape ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    test("split chat|stage, side rail, panels never overflow", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openChat(page, mock.port);
      // Split view: composer and stage visible at the same time.
      await expect(page.getByTestId("chat-input")).toBeVisible();
      // Narration panel sits above the blocks; scroll the stage slot so
      // the viewport-gated diagram mounts, then it shares the split.
      await page.getByTestId("stage-slot").scrollIntoViewIfNeeded();
      await expect(page.getByTestId("scene-stage")).toBeVisible();
      // Side rail: nav stacked at the left edge, not a bottom bar.
      const navChat = await boxOf(page.getByTestId("nav-chat"));
      const navStage = await boxOf(page.getByTestId("nav-stage"));
      const input = await boxOf(page.getByTestId("chat-input"));
      expect(navChat.x + navChat.width).toBeLessThan(input.x);
      expect(navStage.y).toBeGreaterThan(navChat.y + navChat.height - 1);
      expect(Math.abs(navStage.x - navChat.x)).toBeLessThanOrEqual(1);
      const send = await boxOf(page.getByTestId("chat-send"));
      expect(send.y + send.height).toBeLessThanOrEqual(viewport.height + 1);
      await expectNoViewportOverflow(page, "landscape chat");
      await shot(page, "landscape-chat");

      await sendPrompt(page, "Show a pendulum with a length slider", true);
      await expectScene(page, /pendulum/i);
      await page.getByTestId("nav-stage").tap();
      // Chat stays beside the stage; canvas + play controls are one
      // short scroll inside the stage slot, then fit the height.
      await expect(page.getByTestId("chat-input")).toBeVisible();
      await page.getByTestId("scene-canvas").scrollIntoViewIfNeeded();
      await expect(page.getByTestId("scene-canvas")).toBeVisible();
      await page.getByTestId("play-pause").scrollIntoViewIfNeeded();
      const play = await boxOf(page.getByTestId("play-pause"));
      expect(play.y).toBeGreaterThanOrEqual(0);
      expect(play.y + play.height).toBeLessThanOrEqual(viewport.height + 1);
      await expectNoViewportOverflow(page, "landscape stage");
      await shot(page, "landscape-stage");
      // Fullscreen stage toggle expands and exits.
      await page.getByTestId("stage-fullscreen-toggle").tap();
      await expect(page.getByTestId("stage-fullscreen-toggle")).toHaveText("Exit fullscreen");
      await expect(page.getByTestId("stage-slot")).toHaveClass(/stage-expanded/);
      const expanded = await boxOf(page.getByTestId("stage-slot"));
      expect(expanded.width).toBeGreaterThanOrEqual(viewport.width - 1);
      await expectNoViewportOverflow(page, "landscape fullscreen");
      await page.getByTestId("stage-fullscreen-toggle").tap();
      await expect(page.getByTestId("stage-slot")).not.toHaveClass(/stage-expanded/);
      // Settings/inspector take the full width, two columns of cards.
      await page.getByTestId("nav-settings").tap();
      await expect(page.getByTestId("provider-select")).toBeVisible();
      await expect(page.getByTestId("chat-input")).toBeHidden();
      await expectTwoColumnSpread(page, ".settings-panel > fieldset");
      await expectNoViewportOverflow(page, "landscape settings");
      await shot(page, "landscape-settings");
      await page.getByTestId("nav-inspector").tap();
      await expect(page.getByTestId("inspector-summary")).toBeVisible();
      await expectTwoColumnSpread(page, ".inspector-panel > *");
      await expectNoViewportOverflow(page, "landscape inspector");

      // Keyboard open (simulated visual-viewport shrink): chrome
      // drops, composer stays inside the shrunk shell.
      await page.getByTestId("nav-chat").tap();
      await page.evaluate(() => {
        document.documentElement.classList.add("keyboard-open");
        document.documentElement.style.setProperty("--app-viewport-height", "200px");
      });
      await expect(page.locator(".chat-meta")).toBeHidden();
      const shrunkSend = await boxOf(page.getByTestId("chat-send"));
      expect(shrunkSend.y + shrunkSend.height).toBeLessThanOrEqual(201);
      await expectNoViewportOverflow(page, "landscape keyboard");
    });
  });
}

test.describe("landscape artifact + first run (844x390)", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  test("artifact reads text beside sticky diagram", async ({ page }) => {
    await page.goto(`/chat?mock=1&mockBase=http://127.0.0.1:${mock.port}/v1&artifactSample=1`);
    await expect(page.getByTestId("chat-page")).toBeVisible();
    await page.getByTestId("nav-stage").tap();
    await expect(page.getByTestId("artifact-view")).toBeVisible();
    const text = await boxOf(page.locator('.artifact-block[data-kind="text"]').first());
    const diagram = await boxOf(page.locator('.artifact-block[data-kind="diagram"]').first());
    expect(diagram.x).toBeGreaterThan(text.x + text.width - 1);
    const position = await page
      .locator('.artifact-block[data-kind="diagram"]')
      .first()
      .evaluate((el) => getComputedStyle(el).position);
    expect(position).toBe("sticky");
    await expectNoViewportOverflow(page, "landscape artifact");
    await shot(page, "landscape-artifact");
  });
  test("first run without a key offers Settings, not dead-end chips", async ({ page }) => {
    await page.goto("/chat");
    await expect(page.getByTestId("first-run-hint")).toBeVisible();
    await expect(page.getByTestId("suggestion-chip")).toHaveCount(0);
    await page.getByTestId("first-run-open-settings").tap();
    await expect(page.getByTestId("provider-select")).toBeVisible();
    await expectNoViewportOverflow(page, "landscape first run");
  });
});

test.describe("portrait contrast (390x844)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("portrait unchanged: one panel, bottom nav", async ({ page }) => {
    await openChat(page, mock.port);
    await expect(page.getByTestId("chat-input")).toBeVisible();
    await expect(page.getByTestId("scene-stage")).toBeHidden();
    await expect(page.getByTestId("stage-fullscreen-toggle")).toBeHidden();
    const navChat = await boxOf(page.getByTestId("nav-chat"));
    const navStage = await boxOf(page.getByTestId("nav-stage"));
    expect(Math.abs(navStage.y - navChat.y)).toBeLessThanOrEqual(1);
    expect(navStage.x).toBeGreaterThan(navChat.x);
    expect(navChat.y).toBeGreaterThan(700); // bottom bar, not a rail
    await expectNoViewportOverflow(page, "portrait chat");
    await shot(page, "portrait-chat");
  });
});
