import {
  addArtifactBlock,
  artifactBlockCounts,
  editTextBlock,
  moveArtifactBlock,
  removeArtifactBlock,
  replaceArtifactBlock,
  withArtifactPrompt,
  withArtifactTitle,
  type Artifact,
  type ArtifactBlock,
  type ArtifactOpResult,
} from "@manimize/ir";
import {
  issue,
  type ArtifactBlockOp,
  type AutoFix,
  type ValidateOptions,
  type ValidateResult,
  type ValidationIssue,
} from "./envelope.js";
import type { JsonObject } from "./json-value.js";
import { parseArtifactOp } from "./artifact-ops-parse.js";
import { PIPELINE_CONFIG } from "./config.js";
import { noteOf } from "./validate-artifact.js";
import { rejected } from "./validate-parts.js";

/**
 * Artifact-patch validation: parse ops (diagram scenes checked like a
 * scene envelope), then apply them in order to the current artifact via
 * the pure ir block operations. Any failing op rejects the whole
 * envelope with the op index in the path, so repair can fix one thing.
 */

function diagramBlock(
  op: Extract<ArtifactBlockOp, { op: "add-diagram" | "edit-diagram" }>,
  existingTitle: string | undefined,
): ArtifactBlock {
  const title = op.title ?? existingTitle;
  return title === undefined
    ? { kind: "diagram", id: op.blockId, scene: op.scene }
    : { kind: "diagram", id: op.blockId, title, scene: op.scene };
}

/** Apply one op via ir ops. Narration rides on the op but ir text
 * blocks lack the field yet, so the applied artifact drops it. */
function applyOp(artifact: Artifact, op: ArtifactBlockOp, at: string): ArtifactOpResult {
  switch (op.op) {
    case "add-diagram":
      return addArtifactBlock(artifact, diagramBlock(op, undefined), {
        at,
        ...(op.index === null ? {} : { index: op.index }),
      });
    case "add-text":
      return addArtifactBlock(
        artifact,
        { kind: "text", id: op.blockId, markdown: op.markdown },
        { at, ...(op.index === null ? {} : { index: op.index }) },
      );
    case "edit-text":
      return editTextBlock(artifact, op.blockId, op.markdown, at);
    case "edit-diagram": {
      const existing = artifact.blocks.find((block) => block.id === op.blockId);
      if (existing === undefined || existing.kind !== "diagram") {
        return { ok: false, reason: "unknown-block", message: `no diagram block "${op.blockId}"` };
      }
      return replaceArtifactBlock(artifact, diagramBlock(op, existing.title), at);
    }
    case "remove-block": {
      const existing = artifact.blocks.find((block) => block.id === op.blockId);
      if (existing?.kind === "diagram" && artifactBlockCounts(artifact).diagramCount <= 1) {
        return {
          ok: false,
          reason: "last-block",
          message: "an artifact keeps at least one diagram block",
        };
      }
      return removeArtifactBlock(artifact, op.blockId, at);
    }
    case "move-block":
      return moveArtifactBlock(artifact, op.blockId, op.index, at);
    case "set-title":
      return withArtifactTitle(artifact, op.title, at);
    case "set-artifact-prompt":
      return withArtifactPrompt(artifact, op.artifactPrompt, at);
  }
}

type ParsedOps =
  | { readonly ops: readonly ArtifactBlockOp[]; readonly autoFixes: readonly AutoFix[] }
  | { readonly issues: readonly ValidationIssue[]; readonly autoFixes: readonly AutoFix[] };

function parseArtifactOps(raw: unknown, options: ValidateOptions): ParsedOps {
  const autoFixes: AutoFix[] = [];
  if (!Array.isArray(raw) || raw.length === 0) {
    return {
      issues: [issue("artifact", "ops", "artifact-patch needs a non-empty ops array")],
      autoFixes,
    };
  }
  if (raw.length > PIPELINE_CONFIG.maxArtifactOps) {
    return {
      issues: [
        issue("cap", "ops", `${raw.length} ops, over the cap of ${PIPELINE_CONFIG.maxArtifactOps}`),
      ],
      autoFixes,
    };
  }
  const ops: ArtifactBlockOp[] = [];
  const issues: ValidationIssue[] = [];
  raw.forEach((entry, index) => {
    const parsed = parseArtifactOp(entry, index, options, autoFixes);
    if (Array.isArray(parsed)) issues.push(...parsed);
    else ops.push(parsed);
  });
  return issues.length > 0 ? { issues, autoFixes } : { ops, autoFixes };
}

/** {"kind":"artifact-patch","ops":[...],"note":...} against currentArtifact. */
export function artifactPatchEnvelope(raw: JsonObject, options: ValidateOptions): ValidateResult {
  const current = options.currentArtifact ?? null;
  if (current === null) {
    return rejected([
      issue("missing_artifact", "ops", "artifact-patch envelope but there is no current artifact"),
    ]);
  }
  const note = noteOf(raw);
  if ("issues" in note) return rejected(note.issues);
  const parsed = parseArtifactOps(raw["ops"], options);
  if ("issues" in parsed) return rejected(parsed.issues, parsed.autoFixes);
  const at = new Date().toISOString();
  let artifact = current;
  for (let index = 0; index < parsed.ops.length; index += 1) {
    const op = parsed.ops[index];
    if (op === undefined) continue;
    const applied = applyOp(artifact, op, at);
    if (!applied.ok) {
      return rejected(
        [issue("artifact", `ops[${index}]`, `${applied.reason}: ${applied.message}`)],
        parsed.autoFixes,
      );
    }
    artifact = applied.artifact;
  }
  return {
    ok: true,
    autoFixes: parsed.autoFixes,
    envelope: { kind: "artifact-patch", ops: parsed.ops, note: note.note, artifact },
  };
}
