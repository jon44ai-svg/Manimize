/** Regressions: import must not change the provider or overwrite a chat, and
 * temporary mode must never delete a stored chat. */
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { expectScene, openChat, sendPrompt, startMock, type MockHandle } from "./mock-chat";

test.describe.configure({ mode: "serial" });

let mock: MockHandle;
test.beforeAll(async () => {
  mock = await startMock(4391);
});
test.afterAll(() => mock.stop());

const rows = (page: Page) => page.getByTestId("conversation-item");

async function exportProject(page: Page): Promise<{ provider: object }> {
  const download = page.waitForEvent("download");
  await page.getByTestId("export-project").click();
  return JSON.parse(await readFile(await (await download).path(), "utf8"));
}

async function importProject(page: Page, project: unknown): Promise<void> {
  await page.getByTestId("import-project").setInputFiles({
    name: "p.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect(page.getByTestId("chat-status")).toContainText("Imported");
}

test("an imported file cannot change where the key is sent", async ({ page }) => {
  await page.goto("/chat");
  const baseUrl = page.getByTestId("provider-base-url");
  const before = await baseUrl.inputValue();
  const project = await exportProject(page);
  await importProject(page, {
    ...project,
    provider: { ...project.provider, baseUrl: "https://attacker.invalid/v1" },
  });
  await expect(baseUrl).toHaveValue(before);
});

test("import opens its own chat instead of overwriting the open one", async ({ page }) => {
  await openChat(page, mock.port);
  await sendPrompt(page, "Show a pendulum with a length slider");
  await expectScene(page, /pendulum/i);
  const before = await rows(page).count();
  await importProject(page, await exportProject(page));
  await expect(rows(page)).toHaveCount(before + 1);
});

test("leaving temporary mode never deletes a real chat", async ({ page }) => {
  await openChat(page, mock.port);
  await sendPrompt(page, "Show a pendulum with a length slider");
  await expectScene(page, /pendulum/i);
  await page.getByTestId("conversation-new").click();
  await page.getByTestId("temporary-toggle").click();
  await page.getByTestId("conversation-new").click();
  await page.getByTestId("temporary-toggle").click();
  await expect(page.getByTestId("temporary-badge")).toBeHidden();
  await expect(rows(page).filter({ hasText: /pendulum/i })).toHaveCount(1);
});
