import type { Scene } from "@manimize/ir";

/**
 * The generation envelope: the one JSON object the model returns per turn
 * (docs/M2-CONTRACT.md). Validated form — a patch envelope carries the
 * already-applied, already-validated scene alongside its ops.
 */

export type PatchOp =
  | { readonly op: "add"; readonly path: string; readonly value: unknown }
  | { readonly op: "replace"; readonly path: string; readonly value: unknown }
  | { readonly op: "test"; readonly path: string; readonly value: unknown }
  | { readonly op: "remove"; readonly path: string }
  | { readonly op: "move"; readonly path: string; readonly from: string }
  | { readonly op: "copy"; readonly path: string; readonly from: string };

export type EnvelopeKind = "scene" | "patch" | "explain" | "clarify" | "python";

export type GenerationEnvelope =
  | { readonly kind: "scene"; readonly scene: Scene }
  | {
      readonly kind: "patch";
      readonly ops: readonly PatchOp[];
      readonly note: string | null;
      readonly scene: Scene;
    }
  | { readonly kind: "explain"; readonly text: string }
  | { readonly kind: "clarify"; readonly text: string }
  | {
      readonly kind: "python";
      /** Manim-shim Python code; executed via the sandbox port, not here. */
      readonly code: string;
      readonly note: string | null;
    };

export type ValidationIssueCode =
  | "no_json"
  | "invalid_json"
  | "envelope"
  | "scene"
  | "cap"
  | "expression"
  | "patch"
  | "patch_apply"
  | "missing_scene"
  | "python";

export interface ValidationIssue {
  readonly code: ValidationIssueCode;
  readonly path: string;
  readonly message: string;
}

export type ValidateResult =
  | { readonly ok: true; readonly envelope: GenerationEnvelope }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

/**
 * Expression validity oracle. Returns true (valid), false (invalid), or
 * null (cannot decide — treated as no issue). The coordinator injects the
 * real IR parser (stream H) once it lands; until then validate-output uses
 * its conservative local check when no checker is supplied.
 */
export type ExpressionChecker = (expression: string) => boolean | null;

export interface ValidateOptions {
  /** Scene a patch envelope applies to; null rejects patch envelopes. */
  readonly currentScene: Scene | null;
  readonly expressionChecker: ExpressionChecker | null;
}

export function issue(code: ValidationIssueCode, path: string, message: string): ValidationIssue {
  return { code, path, message };
}
