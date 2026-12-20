import type { Artifact, Scene } from "@manimize/ir";
import type { DecisionLogEntry } from "@manimize/llm";
import type { PythonRunView, UsageView } from "./types";

/** Normalized generation result/event views (split from types.ts). */

export type GenerationKind =
  | "scene"
  | "patch"
  | "artifact"
  | "artifact-patch"
  | "explain"
  | "clarify"
  | "python"
  | "error"
  | "unknown";

/** Normalized result of one generateScene call, whatever shape it returns. */
export interface GenerationOutcomeView {
  readonly kind: GenerationKind;
  readonly scene: Scene | null;
  /** Created/patched artifact for artifact kinds; null otherwise. */
  readonly artifact: Artifact | null;
  readonly python: PythonRunView | null;
  readonly text: string | null;
  readonly note: string | null;
  readonly rawText: string | null;
  readonly usage: UsageView | null;
  /** LLM calls made (initial + repairs); null when unreported. */
  readonly attempts: number | null;
  /** Validation/repair issues from the final attempt, human-readable. */
  readonly issues: readonly string[];
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly templateHint: string | null;
}

/** Normalized streaming event from generateScene's onEvent callback. */
export type GenerationEventView =
  | { readonly type: "status"; readonly message: string }
  | { readonly type: "text-delta"; readonly delta: string }
  | { readonly type: "partial-scene"; readonly scene: Scene }
  | { readonly type: "decision"; readonly entry: DecisionLogEntry }
  | { readonly type: "usage"; readonly usage: UsageView; readonly attempt: number | null }
  | {
      readonly type: "python";
      readonly status: "running" | "ok" | "error";
      readonly message: string | null;
    }
  | { readonly type: "ignored" };

export interface GenerationErrorView {
  readonly message: string;
  readonly rawText: string | null;
}
