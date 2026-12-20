import { describe, expect, it } from "vitest";
import { createFetchControl, describeFetchFailure } from "./fetchControl";
import { preselectedModel } from "./preselectModel";
import { OPENROUTER_DEFAULT_MODEL } from "../model-intel/config";
import { defaultCustomProvider } from "./config";
import type { ProviderConfig } from "@manimize/llm";

function provider(patch: Partial<ProviderConfig>): ProviderConfig {
  return { ...defaultCustomProvider(), requiresKey: true, ...patch };
}

describe("describeFetchFailure", () => {
  it("timeout names what timed out, the deadline, and the manual fallback", () => {
    const control = createFetchControl(90_000);
    const message = describeFetchFailure({
      what: "OpenRouter catalog",
      timeoutMs: 90_000,
      error: new Error("signal timed out"),
      control,
      fallbackHint: "type a model name manually below.",
    });
    expect(message).toContain("OpenRouter catalog timed out after 90s");
    expect(message).toContain("type a model name manually");
    control.dispose();
  });

  it("user cancel is distinct from timeout", () => {
    const control = createFetchControl(90_000);
    control.cancel();
    expect(control.signal.aborted).toBe(true);
    const message = describeFetchFailure({
      what: "model list",
      timeoutMs: 90_000,
      error: new Error("aborted"),
      control,
      fallbackHint: "the list above still works.",
    });
    expect(message).toContain("cancelled");
    control.dispose();
  });

  it("deadline abort fires on its own", async () => {
    const control = createFetchControl(5);
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(control.timedOut).toBe(true);
    expect(control.signal.aborted).toBe(true);
    control.dispose();
  });
});

describe("preselectedModel", () => {
  it("OpenRouter + key + no model preselects the built-in cheap default", () => {
    expect(
      preselectedModel({
        provider: provider({ id: "openrouter", model: "" }),
        hasKey: true,
        favorites: [],
      }),
    ).toBe(OPENROUTER_DEFAULT_MODEL);
  });

  it("favorite for the provider wins over the shortlist default", () => {
    expect(
      preselectedModel({
        provider: provider({ id: "openrouter", model: "" }),
        hasKey: true,
        favorites: [{ providerId: "openrouter", providerName: "OpenRouter", model: "x/y" }],
      }),
    ).toBe("x/y");
  });

  it("never overrides a chosen model, and never preselects without a key", () => {
    expect(
      preselectedModel({
        provider: provider({ id: "openrouter", model: "a/b" }),
        hasKey: true,
        favorites: [],
      }),
    ).toBeNull();
    expect(
      preselectedModel({
        provider: provider({ id: "openrouter", model: "" }),
        hasKey: false,
        favorites: [],
      }),
    ).toBeNull();
    expect(
      preselectedModel({
        provider: provider({ id: "openai", model: "" }),
        hasKey: true,
        favorites: [],
      }),
    ).toBeNull();
  });
});
