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

/** JSON Schema for the Scene IR node kinds (2D + wave-4 3D); keep in sync with ir schema.ts. */

const paletteToken = { enum: ["default", "viridis", "plasma", "colorblind", "mono"] };
const expression = {
  type: "string",
  minLength: 1,
  maxLength: GENERATION_LIMITS.maxExpressionLength,
};
const samples = { type: "integer", minimum: 2, maximum: GENERATION_LIMITS.maxPlotSamples };
const points = { type: "array", items: vec3 };

const nodeBase: Record<string, unknown> = {
  id,
  name: schemaString(200),
  color: schemaString(64),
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
    node("plot", { expression, domain: vec2, samples }, ["expression", "domain"]),
    node("vector", { from: vec3, to: vec3, label: schemaString(200) }, ["to"]),
    node("circle", { center: vec3, radius: numericValue }, ["radius"]),
    node("line", { points: { type: "array", items: vec3, minItems: 2 } }, ["points"]),
    node("text", { content: schemaString(10_000), fontSize: numericValue }, ["content"]),
    node(
      "tex",
      { latex: { type: "string", minLength: 1, maxLength: 10_000 }, fontSize: numericValue },
      ["latex"],
    ),
    node(
      "axes3d",
      {
        xRange: vec2,
        yRange: vec2,
        zRange: vec2,
        xLabel: schemaString(200),
        yLabel: schemaString(200),
        zLabel: schemaString(200),
      },
      ["xRange", "yRange", "zRange"],
    ),
    node(
      "surface3d",
      { expression, xDomain: vec2, yDomain: vec2, samples, colormap: paletteToken },
      ["expression", "xDomain", "yDomain"],
    ),
    node("points3d", { points, radius: numericValue }, ["points"]),
    node("line3d", { points: { ...points, minItems: 2 } }, ["points"]),
    node("vector3d", { from: vec3, to: vec3, label: schemaString(200) }, ["to"]),
    node(
      "curve3d",
      {
        xExpression: expression,
        yExpression: expression,
        zExpression: expression,
        domain: vec2,
        samples,
      },
      ["xExpression", "yExpression", "zExpression", "domain"],
    ),
    node(
      "solid3d",
      {
        shape: { enum: ["sphere", "box", "cone", "cylinder"] },
        center: vec3,
        radius: numericValue,
        height: numericValue,
        size: vec3,
      },
      ["shape"],
    ),
  ],
};
