import { GENERATION_LIMITS } from "../config.js";
import {
  schemaId as id,
  schemaNumericValue as numericValue,
  schemaObject,
  schemaString,
  schemaVec2 as vec2,
  schemaVec3 as vec3,
  type JsonSchema,
} from "./json-schema-helpers.js";

/** JSON Schema for the 8 Scene IR node kinds; keep in sync with ir schema.ts. */

const nodeBase: Record<string, unknown> = {
  id,
  name: schemaString(200),
  transform: schemaObject({ position: vec3, rotation: vec3, scale: vec3 }, []),
  style: schemaObject(
    {
      stroke: schemaString(64),
      fill: schemaString(64),
      opacity: { type: "number", minimum: 0, maximum: 1 },
      lineWidth: { type: "number", exclusiveMinimum: 0 },
    },
    [],
  ),
  visible: { type: "boolean" },
};

const node = (kind: string, extra: Record<string, unknown>, required: readonly string[]) =>
  schemaObject({ ...nodeBase, kind: { const: kind }, ...extra }, ["id", "kind", ...required]);

export const sceneNodeJsonSchema: JsonSchema = {
  oneOf: [
    node("group", { childIds: { type: "array", items: id } }, []),
    node(
      "axes",
      {
        xRange: vec2,
        yRange: vec2,
        zRange: vec2,
        xLabel: schemaString(200),
        yLabel: schemaString(200),
      },
      ["xRange", "yRange"],
    ),
    node(
      "plot",
      {
        expression: {
          type: "string",
          minLength: 1,
          maxLength: GENERATION_LIMITS.maxExpressionLength,
        },
        domain: vec2,
        samples: { type: "integer", minimum: 2, maximum: GENERATION_LIMITS.maxPlotSamples },
      },
      ["expression", "domain"],
    ),
    node("vector", { from: vec3, to: vec3, label: schemaString(200) }, ["to"]),
    node("circle", { center: vec3, radius: numericValue }, ["radius"]),
    node("line", { points: { type: "array", items: vec3, minItems: 2 } }, ["points"]),
    node("text", { content: schemaString(10_000), fontSize: numericValue }, ["content"]),
    node(
      "tex",
      { latex: { type: "string", minLength: 1, maxLength: 10_000 }, fontSize: numericValue },
      ["latex"],
    ),
  ],
};
