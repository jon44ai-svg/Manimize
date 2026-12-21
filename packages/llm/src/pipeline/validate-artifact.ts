import {
  ARTIFACT_SCHEMA_VERSION,
  artifactBlockCounts,
  validateArtifact,
  type Artifact,
} from "@manimize/ir";
import {
  AUTO_FIX_KINDS,
  issue,
  type AutoFix,
  type ValidateOptions,
  type ValidateResult,
  type ValidationIssue,
} from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";
import { parseNarration } from "./narration.js";
import { checkedScene, rejected } from "./validate-parts.js";

/**
 * Artifact envelope validation. Omitted bookkeeping fields are filled
 * deterministically (auto-fixes); diagram scenes take the scene path.
 */

export function noteOf(raw: JsonObject): { note: string | null } | { issues: ValidationIssue[] } {
  const note = raw["note"];
  if (note === undefined || note === null) return { note: null };
  if (typeof note !== "string") {
    return { issues: [issue("envelope", "note", "note must be a string when present")] };
  }
  return { note };
}
function slugId(title: unknown): string {
  if (typeof title !== "string") return "artifact";
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug.length > 0 ? slug : "artifact";
}

function filledFix(path: string, message: string): AutoFix {
  return { kind: AUTO_FIX_KINDS.defaultFilled, path, message };
}

type NormalizedArtifact =
  | { readonly artifact: Artifact; readonly autoFixes: readonly AutoFix[] }
  | { readonly issues: readonly ValidationIssue[]; readonly autoFixes: readonly AutoFix[] };

/** Fill one block's id and check its diagram scene / text markdown. */
function fillBlock(
  block: unknown,
  index: number,
  options: ValidateOptions,
  autoFixes: AutoFix[],
  issues: ValidationIssue[],
): unknown {
  if (!isObject(block)) return block;
  const filled: JsonObject = { ...block };
  if (filled["id"] === undefined) {
    filled["id"] = `block-${index + 1}`;
    autoFixes.push(filledFix(`artifact.blocks[${index}].id`, "filled block id"));
  }
  if (filled["kind"] === "diagram") {
    const checked = checkedScene(filled["scene"], options);
    if ("issues" in checked) {
      issues.push(
        ...checked.issues.map((entry) =>
          issue(entry.code, `artifact.blocks[${index}].${entry.path}`, entry.message),
        ),
      );
    } else {
      filled["scene"] = checked.scene;
      autoFixes.push(...checked.autoFixes);
    }
  }
  if (filled["kind"] === "text") {
    if (typeof filled["markdown"] === "string" && filled["markdown"].trim().length === 0) {
      issues.push(
        issue("artifact", `artifact.blocks[${index}].markdown`, "text block markdown is empty"),
      );
    }
    // Narration validated/carried here; ir strips it from the output
    // artifact until its wave-4 schema adds the field (coordinator).
    const at = `artifact.blocks[${index}].narration`;
    const narration = parseNarration(filled["narration"], at, issues, autoFixes);
    if (narration === null) delete filled["narration"];
    else filled["narration"] = narration;
  }
  return filled;
}

/** Fill omitted bookkeeping, check every diagram, then validate whole. */
function normalizeArtifactDoc(
  raw: JsonObject,
  options: ValidateOptions,
  at: string,
): NormalizedArtifact {
  const autoFixes: AutoFix[] = [];
  const issues: ValidationIssue[] = [];
  const doc: JsonObject = { ...raw };
  if (doc["schemaVersion"] === undefined) doc["schemaVersion"] = ARTIFACT_SCHEMA_VERSION;
  if (doc["id"] === undefined) {
    doc["id"] = slugId(doc["title"]);
    autoFixes.push(filledFix("artifact.id", "filled artifact id from its title"));
  }
  if (doc["artifactPrompt"] === undefined) doc["artifactPrompt"] = "";
  if (!isObject(doc["metadata"])) {
    doc["metadata"] = { createdAt: at, updatedAt: at };
    autoFixes.push(filledFix("artifact.metadata", "filled artifact timestamps"));
  }
  if (Array.isArray(doc["blocks"])) {
    doc["blocks"] = doc["blocks"].map((entry: unknown, index: number) =>
      fillBlock(entry, index, options, autoFixes, issues),
    );
  }
  if (issues.length > 0) return { issues, autoFixes };
  const validated = validateArtifact(doc);
  if (!validated.ok) {
    return {
      autoFixes,
      issues: validated.issues.map((entry) =>
        issue("artifact", `artifact.${entry.path}`, entry.message),
      ),
    };
  }
  if (artifactBlockCounts(validated.artifact).diagramCount === 0) {
    return {
      autoFixes,
      issues: [issue("artifact", "artifact.blocks", "artifact needs at least one diagram block")],
    };
  }
  return { artifact: validated.artifact, autoFixes };
}

/** {"kind":"artifact","artifact":{...},"note":...} — a complete new artifact. */
export function artifactEnvelope(raw: JsonObject, options: ValidateOptions): ValidateResult {
  const note = noteOf(raw);
  if ("issues" in note) return rejected(note.issues);
  if (!isObject(raw["artifact"])) {
    return rejected([issue("artifact", "artifact", "artifact envelope needs an artifact object")]);
  }
  const normalized = normalizeArtifactDoc(raw["artifact"], options, new Date().toISOString());
  if ("issues" in normalized) return rejected(normalized.issues, normalized.autoFixes);
  return {
    ok: true,
    autoFixes: normalized.autoFixes,
    envelope: { kind: "artifact", artifact: normalized.artifact, note: note.note },
  };
}
