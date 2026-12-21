import { ARTIFACT_LIMITS } from "@manimize/ir";
import {
  issue,
  type ArtifactBlockOp,
  type AutoFix,
  type ValidateOptions,
  type ValidationIssue,
} from "./envelope.js";
import { isObject, type JsonObject } from "./json-value.js";
import { parseNarration } from "./narration.js";
import { checkedScene } from "./validate-parts.js";

/** Parsing artifact-patch ops from untrusted model output. */

const BLOCK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function bad(issues: ValidationIssue[], path: string, message: string): null {
  issues.push(issue("artifact", path, message));
  return null;
}

function blockIdOf(raw: JsonObject, path: string, issues: ValidationIssue[]): string | null {
  const value = raw["blockId"];
  const valid = typeof value === "string" && value.length <= 128 && BLOCK_ID_PATTERN.test(value);
  return valid ? value : bad(issues, `${path}.blockId`, "blockId must be a valid block id");
}

function markdownOf(raw: JsonObject, path: string, issues: ValidationIssue[]): string | null {
  const value = raw["markdown"];
  if (typeof value !== "string" || value.trim().length === 0) {
    return bad(issues, `${path}.markdown`, "markdown must be non-empty text");
  }
  return value.length > ARTIFACT_LIMITS.maxMarkdownChars
    ? bad(
        issues,
        `${path}.markdown`,
        `markdown over the cap of ${ARTIFACT_LIMITS.maxMarkdownChars}`,
      )
    : value;
}

function indexOf(
  raw: JsonObject,
  path: string,
  issues: ValidationIssue[],
  required: boolean,
): number | null {
  const value = raw["index"];
  if (value === undefined || value === null) {
    return required ? bad(issues, `${path}.index`, "index is required") : null;
  }
  const valid = typeof value === "number" && Number.isInteger(value) && value >= 0;
  return valid ? value : bad(issues, `${path}.index`, "index must be a non-negative integer");
}

function titleOf(raw: JsonObject, path: string, issues: ValidationIssue[]): string | null {
  const value = raw["title"];
  if (value === undefined || value === null) return null;
  const valid = typeof value === "string" && value.length <= ARTIFACT_LIMITS.maxBlockTitleChars;
  return valid ? value : bad(issues, `${path}.title`, "title must be a short string");
}

/** Parse an add-diagram / edit-diagram op (scene checked like a scene envelope). */
function sceneOp(
  raw: JsonObject,
  op: unknown,
  path: string,
  options: ValidateOptions,
  autoFixes: AutoFix[],
  issues: ValidationIssue[],
): ArtifactBlockOp | null {
  const checked = checkedScene(raw["scene"], options);
  if ("issues" in checked) {
    issues.push(
      ...checked.issues.map((entry) => issue(entry.code, `${path}.${entry.path}`, entry.message)),
    );
    return null;
  }
  autoFixes.push(...checked.autoFixes);
  const blockId = blockIdOf(raw, path, issues);
  if (blockId === null) return null;
  const title = titleOf(raw, path, issues);
  return op === "add-diagram"
    ? { op, blockId, title, scene: checked.scene, index: indexOf(raw, path, issues, false) }
    : { op: "edit-diagram", blockId, title, scene: checked.scene };
}

export function parseArtifactOp(
  raw: unknown,
  index: number,
  options: ValidateOptions,
  autoFixes: AutoFix[],
): ArtifactBlockOp | ValidationIssue[] {
  const path = `ops[${index}]`;
  if (!isObject(raw)) return [issue("artifact", path, "op must be an object")];
  const issues: ValidationIssue[] = [];
  const op = raw["op"];
  switch (op) {
    case "add-diagram":
    case "edit-diagram":
      return sceneOp(raw, op, path, options, autoFixes, issues) ?? issues;
    case "add-text": {
      const blockId = blockIdOf(raw, path, issues);
      const markdown = markdownOf(raw, path, issues);
      const narration = parseNarration(raw["narration"], `${path}.narration`, issues, autoFixes);
      const at = indexOf(raw, path, issues, false);
      return blockId !== null && markdown !== null && issues.length === 0
        ? { op, blockId, markdown, narration, index: at }
        : issues;
    }
    case "edit-text": {
      const blockId = blockIdOf(raw, path, issues);
      const markdown = markdownOf(raw, path, issues);
      const narration = parseNarration(raw["narration"], `${path}.narration`, issues, autoFixes);
      return blockId !== null && markdown !== null && issues.length === 0
        ? { op, blockId, markdown, narration }
        : issues;
    }
    case "remove-block": {
      const blockId = blockIdOf(raw, path, issues);
      return blockId !== null ? { op, blockId } : issues;
    }
    case "move-block": {
      const blockId = blockIdOf(raw, path, issues);
      const at = indexOf(raw, path, issues, true);
      return blockId !== null && at !== null ? { op, blockId, index: at } : issues;
    }
    case "set-title": {
      const title = raw["title"];
      return typeof title === "string" && title.trim().length > 0
        ? { op, title }
        : [issue("artifact", `${path}.title`, "title must be non-empty text")];
    }
    case "set-artifact-prompt": {
      const prompt = raw["artifactPrompt"];
      return typeof prompt === "string"
        ? { op, artifactPrompt: prompt }
        : [issue("artifact", `${path}.artifactPrompt`, "artifactPrompt must be a string")];
    }
    default:
      return [issue("artifact", `${path}.op`, `unknown artifact op ${JSON.stringify(op)}`)];
  }
}
