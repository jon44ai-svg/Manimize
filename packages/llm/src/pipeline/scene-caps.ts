import type { Scene } from "@manimize/ir";
import { GENERATION_LIMITS } from "../config.js";
import { issue, type ExpressionChecker, type ValidationIssue } from "./envelope.js";

/**
 * Generation caps + expression checks over an already schema-valid scene.
 * validateScene (ir) owns structure/semantics; this layer owns the M2
 * resource limits a generated scene must stay inside.
 */

const L = GENERATION_LIMITS;

const EXPRESSION_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "exp",
  "log",
  "sqrt",
  "abs",
  "min",
  "max",
  "pow",
]);
const EXPRESSION_CONSTANTS = new Set(["x", "pi", "e"]);

/**
 * Conservative local expression check used until the coordinator injects
 * the real IR parser: allowed characters, balanced parentheses, and every
 * identifier is x, a constant, a known function, or a declared parameter.
 */
export function conservativeExpressionCheck(
  expression: string,
  parameterIds: ReadonlySet<string>,
): boolean {
  if (!/^[0-9a-zA-Z_+\-*/^().,\s%]+$/.test(expression)) return false;
  let depth = 0;
  for (const char of expression) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth < 0) return false;
  }
  if (depth !== 0) return false;
  const identifiers = expression.match(/[A-Za-z_][A-Za-z0-9_]*/g);
  if (identifiers === null) return true;
  return identifiers.every(
    (name) =>
      EXPRESSION_CONSTANTS.has(name) || EXPRESSION_FUNCTIONS.has(name) || parameterIds.has(name),
  );
}

function capIssue(path: string, what: string, actual: number, cap: number): ValidationIssue {
  return issue("cap", path, `${what} is ${actual}, over the cap of ${cap}`);
}

/** Every cap/expression issue in the scene (empty list = within limits). */
export function sceneCapIssues(
  scene: Scene,
  expressionChecker: ExpressionChecker | null,
): readonly ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (scene.nodes.length > L.maxNodes) {
    issues.push(capIssue("scene.nodes", "node count", scene.nodes.length, L.maxNodes));
  }
  if (scene.parameters.length > L.maxParameters) {
    issues.push(
      capIssue("scene.parameters", "parameter count", scene.parameters.length, L.maxParameters),
    );
  }
  if (scene.timeline.tracks.length > L.maxTracks) {
    issues.push(
      capIssue("scene.timeline.tracks", "track count", scene.timeline.tracks.length, L.maxTracks),
    );
  }
  if (scene.timeline.duration > L.maxDurationSeconds) {
    issues.push(
      capIssue(
        "scene.timeline.duration",
        "duration seconds",
        scene.timeline.duration,
        L.maxDurationSeconds,
      ),
    );
  }
  scene.timeline.tracks.forEach((track, i) => {
    if (track.keyframes.length > L.maxKeyframesPerTrack) {
      issues.push(
        capIssue(
          `scene.timeline.tracks[${i}].keyframes`,
          "keyframe count",
          track.keyframes.length,
          L.maxKeyframesPerTrack,
        ),
      );
    }
  });
  const parameterIds = new Set(scene.parameters.map((parameter) => parameter.id));
  scene.nodes.forEach((node, i) => {
    if (node.kind !== "plot") return;
    if (node.samples > L.maxPlotSamples) {
      issues.push(
        capIssue(`scene.nodes[${i}].samples`, "plot samples", node.samples, L.maxPlotSamples),
      );
    }
    if (node.expression.length > L.maxExpressionLength) {
      issues.push(
        capIssue(
          `scene.nodes[${i}].expression`,
          "expression length",
          node.expression.length,
          L.maxExpressionLength,
        ),
      );
      return;
    }
    const verdict =
      expressionChecker === null
        ? conservativeExpressionCheck(node.expression, parameterIds)
        : expressionChecker(node.expression);
    if (verdict === false) {
      issues.push(
        issue(
          "expression",
          `scene.nodes[${i}].expression`,
          `expression "${node.expression}" is not in the allowed grammar (x, parameters, pi, e, sin/cos/tan/exp/log/sqrt/abs/min/max/pow)`,
        ),
      );
    }
  });
  return issues;
}
