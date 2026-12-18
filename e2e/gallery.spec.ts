import { expect, test } from "@playwright/test";

test("gallery shell renders template placeholders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Manimize" })).toBeVisible();
  await expect(page.getByTestId("template-card").first()).toBeVisible();
});
