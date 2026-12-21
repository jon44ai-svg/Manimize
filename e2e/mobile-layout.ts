/** Shared 390x844 bounding-box assertions for the mobile e2e specs. */
import { expect, type Locator, type Page } from "@playwright/test";

export const PHONE_WIDTH = 390;

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("expected a bounding box");
  return box;
}

/** Element inside the phone viewport and clear of the chat bottom nav. */
export async function expectClearOfBottomNav(page: Page, locator: Locator): Promise<void> {
  const nav = await boxOf(page.getByTestId("nav-chat"));
  const box = await boxOf(locator);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(PHONE_WIDTH);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(nav.y + 1);
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/**
 * Document/body scrollWidth plus any visible element sticking out of
 * the viewport (closed drawer and intentional scroll strips excluded).
 * Wave3 stream B: Jo's APK left-clipping / off-screen menu regressions.
 */
export async function expectNoViewportOverflow(page: Page, where: string): Promise<void> {
  const report = await page.evaluate(() => {
    const offenders: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(".chat-page *")) {
      if (el.closest(".conversation-list-panel:not(.conversation-open)") !== null) continue;
      let clipped = false;
      for (let a = el.parentElement; a !== null; a = a.parentElement) {
        const overflowX = getComputedStyle(a).overflowX;
        if (["auto", "scroll", "hidden", "clip"].includes(overflowX)) {
          const aRect = a.getBoundingClientRect();
          if (aRect.left >= -1 && aRect.right <= window.innerWidth + 1) clipped = true;
          break;
        }
      }
      if (clipped) continue;
      const rect = el.getBoundingClientRect();
      const visible = rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
      if (visible && (rect.left < -1 || rect.right > window.innerWidth + 1)) {
        offenders.push(`${el.className} [${rect.left},${rect.right}]`);
      }
    }
    return {
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      innerWidth: window.innerWidth,
      offenders: offenders.slice(0, 5),
    };
  });
  expect(report.docScrollWidth, `${where}: document`).toBeLessThanOrEqual(report.innerWidth);
  expect(report.bodyScrollWidth, `${where}: body`).toBeLessThanOrEqual(report.innerWidth);
  expect(report.offenders, `${where}: elements outside viewport`).toEqual([]);
}

/**
 * Two-column evidence (wave4 landscape settings/inspector): some
 * matching card starts well right of another, so the cards cannot
 * all be stacked in one column.
 */
export async function expectTwoColumnSpread(page: Page, selector: string): Promise<void> {
  const spread = await page.evaluate((sel) => {
    const lefts = [...document.querySelectorAll<HTMLElement>(sel)].map(
      (el) => el.getBoundingClientRect().left,
    );
    return Math.max(...lefts) - Math.min(...lefts);
  }, selector);
  expect(spread).toBeGreaterThan(100);
}
