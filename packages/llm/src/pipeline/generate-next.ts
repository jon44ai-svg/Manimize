import { REASONING_DEFAULTS } from "../config.js";
import { resolveMaxOutputTokens, resolveReasoning } from "../providers/reasoning.js";
import {
  REASONING_EFFORTS,
  type ChatMessage,
  type ProviderConfig,
  type ReasoningSetting,
} from "../types.js";
import type { CompactRepair } from "./repair-prompt.js";

/**
 * Next-call shaping for the generation loop: the initial/regenerate call
 * (full prompt + schema), compact repairs (no schema, patch base set),
 * and the finish=length enlargement (bigger cap, reasoning excluded).
 */

export interface NextCall {
  readonly messages: readonly ChatMessage[];
  readonly sendSchema: boolean;
  readonly repairBaseScene: unknown;
  readonly maxOutputTokens: number;
  readonly reasoning: ReasoningSetting;
}

export function initialCall(provider: ProviderConfig, messages: readonly ChatMessage[]): NextCall {
  return {
    messages,
    sendSchema: true,
    repairBaseScene: null,
    maxOutputTokens: resolveMaxOutputTokens(provider),
    reasoning: resolveReasoning(provider),
  };
}

export function repairCall(repair: CompactRepair, previous: NextCall): NextCall {
  return {
    messages: repair.messages,
    sendSchema: false,
    repairBaseScene: repair.repairBaseScene,
    maxOutputTokens: previous.maxOutputTokens,
    reasoning: previous.reasoning,
  };
}

/** Truncated answer: the next call gets a bigger cap, reasoning excluded. */
export function lengthEnlarged(call: NextCall): NextCall {
  return {
    ...call,
    maxOutputTokens: Math.min(
      REASONING_DEFAULTS.lengthRetryMaxOutputTokens,
      call.maxOutputTokens * REASONING_DEFAULTS.lengthRetryTokenMultiplier,
    ),
    reasoning: { effort: REASONING_EFFORTS.none, exclude: true },
  };
}
