import { parseExpression } from "./expression.js";
import { IR_LIMITS, surfaceGridSize } from "./limits.js";
import type { Range, SceneNode } from "./schema.js";
import type { SceneIssue } from "./validate.js";

/**
 * Semantic checks for wave-4 3D nodes that Zod cannot express: range
 * ordering, expression identifier scope (x/y for surfaces, t for
 * curves, plus declared parameters), the surface vertex budget, and
 * points/values length agreement. Caps come from IR_LIMITS.
 */

function rangeIssue(range: Range, path: string, label: string): SceneIssue[] {
  if (range[0] < range[1]) return [];
  return [
    {
      code: "bad_range",
      path,
      message: `${label} must satisfy min < max (got [${range[0]}, ${range[1]}])`,
    },
  ];
}

function expressionIssues(
  expression: string,
  path: string,
  allowedVars: readonly string[],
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
    .filter((id) => !allowedVars.includes(id) && !paramIds.has(id))
    .map((id): SceneIssue => ({
      code: "bad_expression",
      path,
      message:
        `expression references undeclared parameter "${id}" ` +
        `(declare it or use ${allowedVars.join("/")})`,
    }));
}

export function node3dSemanticIssues(
  node: SceneNode,
  index: number,
  paramIds: ReadonlySet<string>,
): SceneIssue[] {
  const base = `nodes[${index}]`;
  switch (node.kind) {
    case "axes3d":
      return [
        ...rangeIssue(node.xRange, `${base}.xRange`, "xRange"),
        ...rangeIssue(node.yRange, `${base}.yRange`, "yRange"),
        ...rangeIssue(node.zRange, `${base}.zRange`, "zRange"),
      ];
    case "surface3d": {
      const issues = [
        ...rangeIssue(node.xDomain, `${base}.xDomain`, "xDomain"),
        ...rangeIssue(node.yDomain, `${base}.yDomain`, "yDomain"),
        ...expressionIssues(node.expression, `${base}.expression`, ["x", "y"], paramIds),
      ];
      const [nx, ny] = surfaceGridSize(node.samples);
      if (nx * ny > IR_LIMITS.surfaceVerticesMax) {
        issues.push({
          code: "cap_exceeded",
          path: `${base}.samples`,
          message:
            `surface samples ${nx}x${ny} = ${nx * ny} vertices exceeds ` +
            `the ${IR_LIMITS.surfaceVerticesMax} vertex budget`,
        });
      }
      return issues;
    }
    case "points3d":
      if (node.values !== undefined && node.values.length !== node.points.length) {
        return [
          {
            code: "length_mismatch",
            path: `${base}.values`,
            message: `values length ${node.values.length} must match points length ${node.points.length}`,
          },
        ];
      }
      return [];
    case "curve3d":
      return [
        ...rangeIssue(node.domain, `${base}.domain`, "domain"),
        ...expressionIssues(node.xExpression, `${base}.xExpression`, ["t"], paramIds),
        ...expressionIssues(node.yExpression, `${base}.yExpression`, ["t"], paramIds),
        ...expressionIssues(node.zExpression, `${base}.zExpression`, ["t"], paramIds),
      ];
    case "solid3d":
      if (Array.isArray(node.size) && node.size.some((d) => d <= 0)) {
        return [
          {
            code: "bad_range",
            path: `${base}.size`,
            message: "box size components must all be positive",
          },
        ];
      }
      return [];
    default:
      return [];
  }
}
