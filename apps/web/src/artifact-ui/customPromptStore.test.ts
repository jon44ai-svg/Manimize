import { describe, expect, it } from "vitest";
import {
  CUSTOM_USER_PROMPT_STORAGE_KEY,
  loadCustomUserPrompt,
  parseCustomUserPrompt,
  saveCustomUserPrompt,
  type PromptStorageLike,
} from "./customPromptStore";

function memoryBackend(): PromptStorageLike & { readonly entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
  };
}

describe("custom user prompt store", () => {
  it("round-trips through its own localStorage record", () => {
    const backend = memoryBackend();
    expect(loadCustomUserPrompt(backend)).toBe("");
    saveCustomUserPrompt("Always use SI units.", backend);
    expect(backend.entries.has(CUSTOM_USER_PROMPT_STORAGE_KEY)).toBe(true);
    expect(loadCustomUserPrompt(backend)).toBe("Always use SI units.");
    saveCustomUserPrompt("", backend);
    expect(loadCustomUserPrompt(backend)).toBe("");
  });

  it("degrades corrupt or foreign records to empty, never throws", () => {
    expect(parseCustomUserPrompt(null)).toBe("");
    expect(parseCustomUserPrompt("{not json")).toBe("");
    expect(parseCustomUserPrompt(JSON.stringify({ prompt: 42 }))).toBe("");
    expect(parseCustomUserPrompt(JSON.stringify([1, 2]))).toBe("");
    expect(parseCustomUserPrompt(JSON.stringify("plain string record"))).toBe(
      "plain string record",
    );
  });

  it("survives a backend that throws (blocked storage)", () => {
    const blocked: PromptStorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadCustomUserPrompt(blocked)).toBe("");
    expect(() => saveCustomUserPrompt("x", blocked)).not.toThrow();
    expect(loadCustomUserPrompt(null)).toBe("");
  });
});
