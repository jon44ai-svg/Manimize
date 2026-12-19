import { describe, expect, it } from "vitest";
import { formatUsage, sumMessageUsage } from "./usage";
import type { ChatMessageView, UsageView } from "./types";

function message(usage: UsageView | null): ChatMessageView {
  return {
    id: `m-${Math.random()}`,
    role: "assistant",
    text: "done",
    at: "2026-12-19T00:00:00.000Z",
    usage,
    scene: null,
    python: null,
    turn: null,
  };
}

const full: UsageView = { inputTokens: 100, outputTokens: 40, costUsd: 0.012, reasoningTokens: 9 };
const tokensOnly: UsageView = {
  inputTokens: 50,
  outputTokens: 10,
  costUsd: null,
  reasoningTokens: null,
};
const omitted: UsageView = {
  inputTokens: null,
  outputTokens: null,
  costUsd: null,
  reasoningTokens: null,
};

describe("sumMessageUsage", () => {
  it("sums turn usage across messages plus the live turn", () => {
    const total = sumMessageUsage([message(full), message(tokensOnly), message(null)], full);
    expect(total.usage).toEqual({
      inputTokens: 250,
      outputTokens: 90,
      costUsd: 0.024,
      reasoningTokens: 18,
    });
    expect(total.partial).toBe(false);
    expect(total.turns).toBe(3);
  });

  it("flags partial totals when a provider omitted usage", () => {
    const total = sumMessageUsage([message(full), message(omitted)], null);
    expect(total.usage.inputTokens).toBe(100);
    expect(total.partial).toBe(true);
  });

  it("keeps nulls when nothing was ever reported", () => {
    const total = sumMessageUsage([message(omitted)], null);
    expect(total.usage.inputTokens).toBeNull();
    expect(total.turns).toBe(1);
    expect(sumMessageUsage([], null).turns).toBe(0);
  });
});

describe("formatUsage", () => {
  it("shows tokens, reasoning, and cost when present", () => {
    expect(formatUsage(full)).toBe("100 in · 40 out · 9 reasoning · $0.01");
    expect(formatUsage(tokensOnly)).toBe("50 in · 10 out");
    expect(formatUsage(omitted)).toBe("? in · ? out");
  });
});
