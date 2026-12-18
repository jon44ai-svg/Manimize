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
