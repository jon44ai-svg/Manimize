import { DECISION_THRESHOLDS, GENERATION_LIMITS } from "../config.js";
import type { DecisionLogEntry } from "../types.js";
import type { Scene } from "@manimize/ir";
import type { ValidationIssue } from "./envelope.js";
import type {
  DecisionHooks,
  GenerationEvent,
  QualityOutcome,
  RepairTriageOutcome,
  RouteOutcome,
  TemplateHintOutcome,
} from "./generation-types.js";
import { composeSignal, raceAbort } from "./generate-helpers.js";

/**
 * Decision-hook invocation with timeout composition. Non-guard hooks fail
 * open to their deterministic default (the points layer already falls back
 * internally; a throw here must not kill generation). The guard fails
 * closed: its error propagates and generation stops.
 */

export interface HookContext {
  readonly hooks: DecisionHooks | null;
  readonly signal: AbortSignal | null;
  readonly onEvent: (event: GenerationEvent) => void;
}

async function callHook<T extends { readonly log: DecisionLogEntry | null }>(
  context: HookContext,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const composed = composeSignal(context.signal, GENERATION_LIMITS.decisionTimeoutMs);
  try {
    const outcome = await raceAbort(run(composed.signal), composed.signal);
    if (outcome.log !== null) context.onEvent({ type: "decision", entry: outcome.log });
    return outcome;
  } finally {
    composed.cleanup();
  }
}

export async function runGuard(context: HookContext, prompt: string): Promise<string | null> {
  const guard = context.hooks === null ? null : context.hooks.guard;
  if (guard === null) return null;
  const outcome = await callHook(context, (signal) => guard({ prompt, signal }));
  return outcome.allowed ? null : (outcome.reason ?? "request refused by the injection guard");
}

export async function runRoute(
  context: HookContext,
  prompt: string,
  hasScene: boolean,
): Promise<RouteOutcome | null> {
  const route = context.hooks === null ? null : context.hooks.route;
  if (route === null) return null;
  try {
    return await callHook(context, (signal) => route({ prompt, hasScene, signal }));
  } catch {
    return null;
  }
}

export async function runTemplateHint(
  context: HookContext,
  prompt: string,
): Promise<TemplateHintOutcome | null> {
  const hint = context.hooks === null ? null : context.hooks.templateHint;
  if (hint === null) return null;
  try {
    return await callHook(context, (signal) => hint({ prompt, signal }));
  } catch {
    return null;
  }
}

export async function runRepairTriage(
  context: HookContext,
  input: { readonly issues: readonly ValidationIssue[]; readonly attempt: number },
): Promise<RepairTriageOutcome> {
  const triage = context.hooks === null ? null : context.hooks.repairTriage;
  if (triage === null) return { action: "repair", log: null };
  try {
    return await callHook(context, (signal) =>
      triage({ issues: input.issues, attempt: input.attempt, signal }),
    );
  } catch {
    return { action: "repair", log: null };
  }
}

/** Quality feedback when the scene scores under the auto-repair threshold. */
export async function runQuality(
  context: HookContext,
  input: { readonly scene: Scene; readonly prompt: string },
): Promise<string | null> {
  const quality = context.hooks === null ? null : context.hooks.quality;
  if (quality === null) return null;
  let outcome: QualityOutcome;
  try {
    outcome = await callHook(context, (signal) =>
      quality({ scene: input.scene, prompt: input.prompt, signal }),
    );
  } catch {
    return null;
  }
  if (outcome.score >= DECISION_THRESHOLDS.qualityAutoRepairBelow) return null;
  return outcome.feedback ?? "The scene scored low on quality; improve clarity and labelling.";
}
