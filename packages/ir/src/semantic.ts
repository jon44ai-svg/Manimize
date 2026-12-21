import { parseExpression } from "./expression.js";
import { node3dSemanticIssues } from "./semantic-3d.js";
import type { NumericValue, Scene } from "./schema.js";
import type { SceneIssue } from "./validate.js";

/**
 * Semantic checks Zod cannot express: id uniqueness, cross-references,
 * parameter ranges, keyframe ordering, and plot expression validity
 * (parseable, and every identifier is x or a declared parameter).
 */

function paramRefs(value: NumericValue, path: string, out: { id: string; path: string }[]): void {
  if (typeof value === "object") out.push({ id: value.param, path });
}

function expressionIssues(
  expression: string,
  path: string,
  paramIds: ReadonlySet<string>,
): SceneIssue[] {
  const parsed = parseExpression(expression);
  if (!parsed.ok) {
    return [
      {
        code: "bad_expression",
        path,
        message: `invalid expression at character ${parsed.position}: ${parsed.error}`,
      },
    ];
  }
  return parsed.identifiers
    .filter((id) => id !== "x" && !paramIds.has(id))
    .map((id): SceneIssue => ({
      code: "bad_expression",
      path,
      message: `expression references undeclared parameter "${id}" (declare it or use x)`,
    }));
}

export function semanticIssues(scene: Scene): SceneIssue[] {
  const issues: SceneIssue[] = [];
  const seen = new Map<string, string>();
  const claim = (id: string, path: string): void => {
    const first = seen.get(id);
    if (first !== undefined) {
      issues.push({
        code: "duplicate_id",
        path,
        message: `duplicate id "${id}" (first at ${first})`,
      });
    } else {
      seen.set(id, path);
    }
  };

  scene.parameters.forEach((p, i) => {
    claim(p.id, `parameters[${i}]`);
    if (p.min >= p.max) {
      issues.push({
        code: "param_range",
        path: `parameters[${i}]`,
        message: `parameter "${p.id}" has min >= max (${p.min} >= ${p.max})`,
      });
    } else if (p.default < p.min || p.default > p.max) {
      issues.push({
        code: "param_range",
        path: `parameters[${i}].default`,
        message: `parameter "${p.id}" default ${p.default} outside [${p.min}, ${p.max}]`,
      });
    }
  });
  scene.nodes.forEach((n, i) => claim(n.id, `nodes[${i}]`));
  scene.timeline.tracks.forEach((t, i) => claim(t.id, `timeline.tracks[${i}]`));

  const paramIds = new Set(scene.parameters.map((p) => p.id));
  const nodeIds = new Set(scene.nodes.map((n) => n.id));
  const refs: { id: string; path: string }[] = [];

  scene.nodes.forEach((node, i) => {
    if (node.kind === "group") {
      node.childIds.forEach((childId, j) => {
        if (!nodeIds.has(childId)) {
          issues.push({
            code: "unknown_child",
            path: `nodes[${i}].childIds[${j}]`,
            message: `group "${node.id}" references unknown node "${childId}"`,
          });
        }
      });
    }
    if (node.kind === "plot") {
      issues.push(...expressionIssues(node.expression, `nodes[${i}].expression`, paramIds));
    }
    if (node.kind === "circle") paramRefs(node.radius, `nodes[${i}].radius`, refs);
    if (node.kind === "text" || node.kind === "tex") {
      paramRefs(node.fontSize, `nodes[${i}].fontSize`, refs);
    }
    issues.push(...node3dSemanticIssues(node, i, paramIds));
  });

  scene.timeline.tracks.forEach((track, i) => {
    if (!nodeIds.has(track.targetId)) {
      issues.push({
        code: "unknown_target",
        path: `timeline.tracks[${i}].targetId`,
        message: `track "${track.id}" targets unknown node "${track.targetId}"`,
      });
    }
    let previous = -Infinity;
    track.keyframes.forEach((kf, j) => {
      const path = `timeline.tracks[${i}].keyframes[${j}]`;
      if (kf.time < previous) {
        issues.push({ code: "keyframe_order", path, message: "keyframes must be sorted by time" });
      }
      if (kf.time > scene.timeline.duration) {
        issues.push({
          code: "keyframe_out_of_range",
          path,
          message: `keyframe at ${kf.time}s exceeds timeline duration ${scene.timeline.duration}s`,
        });
      }
      previous = kf.time;
      paramRefs(kf.value, `${path}.value`, refs);
    });
  });

  for (const ref of refs) {
    if (!paramIds.has(ref.id)) {
      issues.push({
        code: "unknown_param",
        path: ref.path,
        message: `reference to undeclared parameter "${ref.id}"`,
      });
    }
  }
  return issues;
}
