/**
 * Playwright smoke stub (M0, stream C).
 *
 * Contract with the scaffold stream:
 *   - playwright.config.* at repo root: testDir ./e2e, baseURL + webServer
 *     serving the production build/preview (CI sets E2E_SKIP_BUILD=1 after
 *     building; locally the config builds or reuses a dev server).
 *   - Headless Chromium with SwiftShader flags for WebGL2 (CI baseline);
 *     WebGPU project opt-in only, asserting the backend actually picked.
 *   - App hooks below: data-testid="app-root" on the shell root and
 *     data-testid="stage-canvas" on the render stage canvas. If the
 *     scaffold names them differently, change SELECTORS here — one place.
 *
 * Keep this suite a smoke test: boot, stage present, no console errors.
 * Template/slider/orbit behaviour belongs in per-milestone specs (M1+),
 * golden-frame tests next to the renderer.
 */
import { expect, test } from '@playwright/test';

const SELECTORS = {
  appRoot: '[data-testid="app-root"]',
  stageCanvas: '[data-testid="stage-canvas"]',
  // TODO(M1): backend indicator hook, e.g. data-testid="render-backend"
  // with data-backend="webgl2"|"webgpu"; assert it matches the project
  // so a silent WebGPU->WebGL fallback fails instead of passing vacuously.
} as const;

test.describe('smoke', () => {
  test('app boots, stage renders, no console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(String(error)));

    await page.goto('/');

    await expect(page).toHaveTitle(/manimize/i);
    await expect(page.locator(SELECTORS.appRoot)).toBeVisible();
    await expect(page.locator(SELECTORS.stageCanvas)).toBeVisible();

    // Stage has real size (not a collapsed 0x0 canvas).
    const box = await page.locator(SELECTORS.stageCanvas).boundingBox();
    expect(box).not.toBeNull();
    expect(box?.width ?? 0).toBeGreaterThan(0);
    expect(box?.height ?? 0).toBeGreaterThan(0);

    expect(consoleErrors).toEqual([]);
  });
});
