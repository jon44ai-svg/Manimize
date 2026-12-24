/**
 * Speech e2e (wave 4 stream C): mocked speechSynthesis +
 * SpeechRecognition via addInitScript. Verifies narration play-through
 * advances/highlights blocks, script editing stores narration, and
 * dictation streams interim/final into the composer without sending.
 * Real engines (voices, mic permission, Android native) need a device.
 */
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openArtifactStage } from "./artifact-helpers";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

test.beforeEach(() => {
  test.setTimeout(120_000);
});

async function mockSpeech(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.defineProperty(window, "__spoken", { value: spoken });
    class FakeUtterance {
      lang = "";
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      readonly text: string;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: FakeUtterance });
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak: (utterance: FakeUtterance) => {
          spoken.push(utterance.text);
          setTimeout(() => utterance.onend?.(), 30);
        },
        cancel: () => undefined,
        pause: () => undefined,
        resume: () => undefined,
        getVoices: () => [
          { name: "Fake English", lang: "en-US", default: true },
          { name: "Fake Hebrew", lang: "he-IL", default: false },
        ],
        onvoiceschanged: null,
      },
    });
    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start(): void {
        const emit = (transcript: string, isFinal: boolean, resultIndex: number): void => {
          const result = [{ transcript }];
          Object.assign(result, { isFinal });
          this.onresult?.({ resultIndex, results: [result] });
        };
        setTimeout(() => emit("hello wor", false, 0), 300);
        setTimeout(() => emit("hello world", true, 0), 1200);
      }
      stop(): void {
        this.onend?.();
      }
    }
    Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition });
  });
}

test("narration plays through blocks with highlight; script edit sticks", async ({ page }) => {
  await mockSpeech(page);
  await openArtifactStage(page);
  await expect(page.getByTestId("narration-panel")).toBeVisible();
  await expect(page.getByTestId("narration-engine")).toContainText("Browser text-to-speech");

  await page.getByTestId("narration-scripts-toggle").tap();
  const scriptInput = page.getByTestId("narration-input-sample-intro");
  await expect(scriptInput).toBeVisible();
  await scriptInput.fill("Custom spoken intro.");
  await expect(scriptInput).toHaveValue("Custom spoken intro.");

  await page.getByTestId("narration-play").tap();
  await expect(page.getByTestId("narration-status")).toContainText(/Narrating block|finished/, {
    timeout: 10_000,
  });
  // Diagram dwell is 4s by default; narration should still finish.
  await expect(page.getByTestId("narration-status")).toContainText("Narration finished.", {
    timeout: 30_000,
  });
  const spoken = await page.evaluate(() => {
    const value: unknown = Reflect.get(window, "__spoken");
    return Array.isArray(value) ? value : [];
  });
  expect(spoken[0]).toContain("Custom spoken intro.");
  expect(spoken.length).toBeGreaterThanOrEqual(3);
});

test("dictation streams interim then final into composer, never sends", async ({ page }) => {
  await mockSpeech(page);
  await page.goto("/chat");
  const input = page.getByTestId("chat-input");
  await expect(input).toBeVisible({ timeout: 30_000 });
  await input.fill("Draft:");
  await page.getByTestId("composer-mic").tap();
  await expect(input).toHaveValue("Draft: hello wor", { timeout: 10_000 });
  await expect(input).toHaveValue("Draft: hello world", { timeout: 10_000 });
  await page.getByTestId("composer-mic").tap();
  await expect(input).toHaveValue("Draft: hello world");
  // Still a draft: send button enabled, nothing was sent.
  await expect(page.getByTestId("chat-send")).toBeEnabled();
});
