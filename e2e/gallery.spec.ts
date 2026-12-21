import { expect, test } from "@playwright/test";

test("gallery lists all 12 templates with a live featured stage", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Manimize" })).toBeVisible();
  await expect(page.getByTestId("template-card")).toHaveCount(12);
  await expect(page.getByTestId("stage-canvas")).toBeVisible();
  await expect(page.getByTestId("tex-labels")).not.toBeEmpty();
  expect(consoleErrors).toEqual([]);
});

test("gallery card opens the scene page", async ({ page }) => {
  await page.goto("/");
  await page
    .getByTestId("template-card")
    .filter({ hasText: "Pendulum" })
    .getByRole("link", { name: "Open" })
    .click();
  await expect(page).toHaveURL(/\/scene\/pendulum$/);
  await expect(page.getByTestId("stage-canvas")).toBeVisible();
  await expect(page.getByTestId("play-pause")).toBeVisible();
});
