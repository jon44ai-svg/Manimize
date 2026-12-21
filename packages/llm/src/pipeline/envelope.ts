import type { Artifact, Scene } from "@manimize/ir";
import type { ArtifactBlockOp } from "./artifact-envelope.js";

export type { ArtifactBlockOp } from "./artifact-envelope.js";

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

export type EnvelopeKind =
  | "scene"
  | "patch"
  | "explain"
  | "clarify"
  | "python"
  | "artifact"
  | "artifact-patch";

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
      readonly kind: "artifact";
      /** Complete new artifact (validated; metadata/id filled when omitted). */
      readonly artifact: Artifact;
      readonly note: string | null;
    }
  | {
      readonly kind: "artifact-patch";
      readonly ops: readonly ArtifactBlockOp[];
      readonly note: string | null;
      /** The current artifact with every op applied and validated. */
      readonly artifact: Artifact;
    }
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
  | "python"
  | "artifact"
  | "missing_artifact";

export interface ValidationIssue {
  readonly code: ValidationIssueCode;
  readonly path: string;
  readonly message: string;
}

/** One deterministic pre-repair applied before any LLM repair call. */
export const AUTO_FIX_KINDS = {
  fencedJson: "fenced-json",
  proseTrimmed: "prose-trimmed",
  trailingCommas: "trailing-commas",
  truncationClosed: "truncation-closed",
  controlCharsEscaped: "control-chars-escaped",
  defaultFilled: "default-filled",
  referenceRetargeted: "reference-retargeted",
  trackDropped: "track-dropped",
  childDropped: "child-dropped",
  parameterDeclared: "parameter-declared",
  duplicateIdRenamed: "duplicate-id-renamed",
  keyframesFixed: "keyframes-fixed",
  easingFixed: "easing-fixed",
  kindAliased: "kind-aliased",
  tokenFixed: "token-fixed",
} as const;
export type AutoFixKind = (typeof AUTO_FIX_KINDS)[keyof typeof AUTO_FIX_KINDS];

export interface AutoFix {
  readonly kind: AutoFixKind;
  /** Dotted path the fix touched ("$" for whole-output salvage). */
  readonly path: string;
  readonly message: string;
}

export type ValidateResult =
  | {
      readonly ok: true;
      readonly envelope: GenerationEnvelope;
      readonly autoFixes: readonly AutoFix[];
    }
  | {
      readonly ok: false;
      readonly issues: readonly ValidationIssue[];
      readonly autoFixes: readonly AutoFix[];
    };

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
  /**
   * Unvalidated scene document a repair patch applies to (the model's own
   * failing scene), so a compact repair can answer with patch ops instead
   * of resending the whole scene. Null outside repair turns; when set it
   * takes precedence over currentScene for patch envelopes.
   */
  readonly repairBaseScene: unknown;
  /**
   * Artifact an artifact-patch envelope applies to. Optional for backward
   * compatibility with existing callers; null/absent rejects
   * artifact-patch envelopes with missing_artifact.
   */
  readonly currentArtifact?: Artifact | null;
}

export function issue(code: ValidationIssueCode, path: string, message: string): ValidationIssue {
  return { code, path, message };
}
