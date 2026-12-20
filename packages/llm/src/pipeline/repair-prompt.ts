import type { ChatMessage } from "../types.js";
import { PIPELINE_CONFIG } from "./config.js";
import type { ValidationIssue } from "./envelope.js";
import { extractJson } from "./extract-json.js";
import { isObject, type JsonObject } from "./json-value.js";
import { fragments, idList } from "./repair-fragments.js";
import { irSchemaSummary } from "./prompt-ir.js";

/**
 * Compact repair turns: errors + failing fragment(s) + declared id
 * lists, asking for patch ops against the model's own scene or one
 * full envelope when unparseable. No catalog/schema/history resend.
 */
export interface CompactRepair {
  readonly messages: readonly ChatMessage[];
  /** Scene document patch ops apply to; null = full-envelope repair. */
  readonly repairBaseScene: unknown;
}

const PATCH_SYSTEM = [
  "You are Manimize's repair step. The scene JSON you produced failed validation.",
  'Reply with ONE JSON object only, no prose, no fences: {"kind":"patch","ops":[RFC 6902 ops],"note":"what you fixed"}.',
  "Ops address the scene document directly (e.g. /timeline/tracks/3/targetId, /nodes/1/style/stroke, /parameters/0/max, /nodes/- to append, remove to delete).",
  'Track targetId and group childIds must be declared node ids from the list given; {param:"id"} must reference a declared parameter.',
  'Only if patch ops cannot express the fix, reply {"kind":"scene","scene":{...}} with the complete corrected scene instead.',
].join("\n");

function fullEnvelopeSystem(pythonEnabled: boolean): string {
  return [
    "You are Manimize's repair step. Your previous output failed validation.",
    "Reply with one corrected envelope JSON object only: no prose, no markdown fences.",
    '{"kind":"scene","scene":{...}} | {"kind":"patch","ops":[...],"note":"..."} | {"kind":"explain","text":"..."} | {"kind":"clarify","text":"..."}' +
      (pythonEnabled ? ' | {"kind":"python","code":"...","note":"..."}' : ""),
    "",
    irSchemaSummary(),
  ].join("\n");
}

function issueLines(issues: readonly ValidationIssue[]): string {
  const listed = issues
    .slice(0, PIPELINE_CONFIG.repairMaxIssuesListed)
    .map((entry) => `- ${entry.path}: ${entry.message}`);
  const hidden = issues.length - listed.length;
  if (hidden > 0) listed.push(`- …and ${hidden} more issues of the same kinds`);
  return listed.join("\n");
}

function patchRepair(
  scene: JsonObject,
  problem: string,
  prompt: string,
  issues: readonly ValidationIssue[],
): CompactRepair {
  const fragmentText = fragments(scene, issues);
  const user = [
    `Original request: ${prompt}`,
    "",
    problem,
    "",
    `Declared node ids: ${idList(scene["nodes"], true)}`,
    `Declared parameter ids: ${idList(scene["parameters"], false)}`,
    ...(fragmentText === "" ? [] : ["", "Failing fragment(s) of your scene:", fragmentText]),
    "",
    "Reply with patch ops fixing every issue; resend the whole scene only if ops cannot express the fix.",
  ].join("\n");
  return {
    messages: [
      { role: "system", content: PATCH_SYSTEM },
      { role: "user", content: user },
    ],
    repairBaseScene: scene,
  };
}

function cappedRaw(rawText: string): string {
  const cap = PIPELINE_CONFIG.repairRawMaxChars;
  if (rawText.length <= cap) return rawText;
  const head = Math.floor(cap / 2);
  return `${rawText.slice(0, head)}\n…[middle truncated]…\n${rawText.slice(-(cap - head))}`;
}

export interface RepairInput {
  readonly issues: readonly ValidationIssue[];
  readonly rawText: string;
  readonly prompt: string;
  readonly pythonEnabled: boolean;
}

/** Compact repair for one invalid attempt (see module comment). */
export function buildCompactRepair(input: RepairInput): CompactRepair {
  const problem = `Your previous envelope failed validation:\n${issueLines(input.issues)}`;
  const extracted = extractJson(input.rawText);
  if (extracted.ok && isObject(extracted.value)) {
    const envelope = extracted.value;
    const scene: unknown = isObject(envelope["scene"]) ? envelope["scene"] : envelope;
    if (isObject(scene) && (Array.isArray(scene["nodes"]) || isObject(scene["timeline"]))) {
      return patchRepair(scene, problem, input.prompt, input.issues);
    }
    if (envelope["kind"] === "python" && typeof envelope["code"] === "string") {
      const user = [
        `Original request: ${input.prompt}`,
        "",
        problem,
        "",
        "Your python code:",
        cappedRaw(envelope["code"]),
        "",
        "Reply with one corrected envelope (python with fixed code, or a scene envelope).",
      ].join("\n");
      return {
        messages: [
          { role: "system", content: fullEnvelopeSystem(input.pythonEnabled) },
          { role: "user", content: user },
        ],
        repairBaseScene: null,
      };
    }
  }
  const user = [
    `Original request: ${input.prompt}`,
    "",
    problem,
    "",
    "Your previous output:",
    cappedRaw(input.rawText),
    "",
    "Reply with one corrected envelope JSON object only. Fix every issue; keep everything that was already right.",
  ].join("\n");
  return {
    messages: [
      { role: "system", content: fullEnvelopeSystem(input.pythonEnabled) },
      { role: "user", content: user },
    ],
    repairBaseScene: null,
  };
}

/** Quality-feedback repair: patch ops against the valid generated scene. */
export function buildQualityRepair(input: {
  readonly scene: JsonObject;
  readonly feedback: string;
  readonly prompt: string;
}): CompactRepair {
  return patchRepair(
    input.scene,
    `Quality feedback on your scene: ${input.feedback}`,
    input.prompt,
    [],
  );
}
