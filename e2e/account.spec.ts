/**
 * M5 account e2e (phone): not-configured → save Supabase config →
 * magic-link request → OTP sign-in → artifact sync, all against a
 * route-mocked Supabase (no real project/credentials exist yet).
 * Asserts the sync request body carries no API-key material.
 */
import { expect, test, type Route } from "@playwright/test";
import { useMock } from "./export-helpers";
import { openChat, reveal } from "./mock-chat";

const mock = useMock(9399);
const SUPABASE = "https://demo.supabase.co";

test.describe("phone account settings", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("not-configured → config → magic link → OTP → sync (mocked Supabase)", async ({ page }) => {
    const syncBodies: string[] = [];
    await page.route(`${SUPABASE}/**`, async (route: Route) => {
      const url = route.request().url();
      const json = (status: number, body: unknown) =>
        route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (url.includes("/auth/v1/otp")) return json(200, {});
      if (url.includes("/auth/v1/verify")) {
        return json(200, {
          access_token: "access-1",
          refresh_token: "refresh-1",
          expires_in: 3600,
          user: { id: "user-1", email: "jo@example.com" },
        });
      }
      if (url.includes("/rest/v1/artifacts")) {
        if (route.request().method() === "GET") return json(200, []);
        syncBodies.push(route.request().postData() ?? "");
        return route.fulfill({ status: 201, body: "" });
      }
      return json(404, { msg: "unexpected" });
    });

    await openChat(page, mock.port());
    await reveal(page, "settings-open", /settings/i);
    await page
      .getByTestId("settings-open")
      .click()
      .catch(() => undefined);
    await expect(page.getByTestId("account-settings")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("account-status")).toContainText(/not configured/i);

    await page.getByTestId("account-supabase-url").fill(SUPABASE);
    await page.getByTestId("account-supabase-anon-key").fill("anon-public-key");
    await page.getByTestId("account-save-config").click();
    await expect(page.getByTestId("account-status")).toContainText(/signed out/i);

    await page.getByTestId("account-email").fill("jo@example.com");
    await page.getByTestId("account-send-link").click();
    await expect(page.getByTestId("account-status")).toContainText(/magic link sent/i, {
      timeout: 15_000,
    });

    await page.getByTestId("account-otp-code").fill("123456");
    await page.getByTestId("account-verify-otp").click();
    await expect(page.getByTestId("account-status")).toContainText(
      /signed in as jo@example\.com/i,
      {
        timeout: 15_000,
      },
    );

    await page.getByTestId("account-sync").click();
    await expect(page.getByTestId("account-message")).toContainText(/sync done/i, {
      timeout: 15_000,
    });
    for (const body of syncBodies) {
      expect(body.toLowerCase()).not.toContain("apikey");
      expect(body.toLowerCase()).not.toContain("api_key");
      expect(body).not.toContain("anon-public-key");
    }
  });

  test("local demo signs in without a server and syncs locally", async ({ page }) => {
    await openChat(page, mock.port());
    await reveal(page, "settings-open", /settings/i);
    await page
      .getByTestId("settings-open")
      .click()
      .catch(() => undefined);
    await expect(page.getByTestId("account-demo")).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("account-demo").click();
    await expect(page.getByTestId("account-status")).toContainText(/local demo/i);
    await page.getByTestId("account-sync").click();
    await expect(page.getByTestId("account-message")).toContainText(/sync done/i, {
      timeout: 15_000,
    });
    await page.getByTestId("account-sign-out").click();
    await expect(page.getByTestId("account-status")).toContainText(/not configured/i);
  });
});
