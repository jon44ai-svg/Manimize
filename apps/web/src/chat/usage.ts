import type { ChatMessageView, UsageView } from "./types";

/**
 * Token/cost accounting for the chat UI. Usage events from the pipeline
 * are cumulative within a turn, and each finished assistant message
 * carries its turn total, so the session total is a plain sum over
 * messages (plus the live turn while generating — see ChatPanel).
 */

export const EMPTY_USAGE: UsageView = {
  inputTokens: null,
  outputTokens: null,
  costUsd: null,
  reasoningTokens: null,
};

function addField(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return a + b;
}

function addUsage(a: UsageView, b: UsageView): UsageView {
  return {
    inputTokens: addField(a.inputTokens, b.inputTokens),
    outputTokens: addField(a.outputTokens, b.outputTokens),
    costUsd: addField(a.costUsd, b.costUsd),
    reasoningTokens: addField(a.reasoningTokens, b.reasoningTokens),
  };
}

export interface UsageTotal {
  readonly usage: UsageView;
  /** True when some turn omitted a field, so a shown number is a floor. */
  readonly partial: boolean;
  /** Turns that reported any usage object at all. */
  readonly turns: number;
}

export function sumMessageUsage(
  messages: readonly ChatMessageView[],
  liveTurnUsage: UsageView | null,
): UsageTotal {
  let usage = EMPTY_USAGE;
  let partial = false;
  let turns = 0;
  const fold = (candidate: UsageView | null): void => {
    if (candidate === null) return;
    turns += 1;
    if (candidate.inputTokens === null || candidate.outputTokens === null) partial = true;
    usage = addUsage(usage, candidate);
  };
  for (const message of messages) fold(message.usage);
  fold(liveTurnUsage);
  return { usage, partial, turns };
}

function formatCount(value: number | null): string {
  return value === null ? "?" : value.toLocaleString("en-US");
}

function formatCost(costUsd: number): string {
  return costUsd < 0.01 ? `$${costUsd.toFixed(4)}` : `$${costUsd.toFixed(2)}`;
}

/** "1,234 in · 567 out" plus cost/reasoning when the provider reported them. */
export function formatUsage(usage: UsageView): string {
  const parts = [`${formatCount(usage.inputTokens)} in`, `${formatCount(usage.outputTokens)} out`];
  if (usage.reasoningTokens !== null) {
    parts.push(`${formatCount(usage.reasoningTokens)} reasoning`);
  }
  if (usage.costUsd !== null) parts.push(formatCost(usage.costUsd));
  return parts.join(" · ");
}

export const USAGE_OMITTED_TITLE =
  "The provider did not report token usage for this turn, so counts show “?”.";

/** Tooltip explaining any “?” / partial total; null when fully reported. */
export function usageTitle(total: UsageTotal): string | null {
  if (total.turns === 0) return "No generation yet in this conversation.";
  if (total.usage.inputTokens === null && total.usage.outputTokens === null) {
    return USAGE_OMITTED_TITLE;
  }
  if (total.partial) {
    return "Some turns did not report usage; totals count only reported turns.";
  }
  return null;
}
