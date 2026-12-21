import { GENERATION_LIMITS } from "../config.js";

/**
 * Hand-written JSON Schema mirroring packages/ir/src/schema.ts (Scene IR
 * v1) plus GENERATION_LIMITS caps. KEEP IN SYNC with ir schema.ts;
 * validate-output.ts remains the authority at runtime.
 */

import {
  schemaId as id,
  schemaNumber as num,
  schemaNumericValue as numericValue,
  schemaObject,
  schemaString,
  type JsonSchema,
} from "./json-schema-helpers.js";
import { sceneNodeJsonSchema } from "./node-schema-json.js";

export type { JsonSchema } from "./json-schema-helpers.js";

const parameter: JsonSchema = schemaObject(
  {
    id,
    label: { type: "string", minLength: 1, maxLength: 200 },
    kind: { const: "number" },
    min: num,
    max: num,
    step: { type: "number", exclusiveMinimum: 0 },
    default: num,
    unit: schemaString(32),
  },
  ["id", "label", "kind", "min", "max", "default"],
);

const keyframe: JsonSchema = schemaObject(
  {
    time: { type: "number", minimum: 0 },
    value: numericValue,
    easing: { enum: ["linear", "easeIn", "easeOut", "easeInOut", "smoothstep", "step"] },
  },
  ["time", "value"],
);

const track: JsonSchema = schemaObject(
  {
    id,
    targetId: id,
    property: { type: "string", minLength: 1, maxLength: 128 },
    keyframes: {
      type: "array",
      items: keyframe,
      minItems: 1,
      maxItems: GENERATION_LIMITS.maxKeyframesPerTrack,
    },
  },
  ["id", "targetId", "property", "keyframes"],
);

export const sceneJsonSchema: JsonSchema = schemaObject(
  {
    version: { const: 1 },
    id,
    title: { type: "string", minLength: 1, maxLength: 300 },
    seed: { type: "integer", minimum: 0 },
    fps: { type: "integer", minimum: 1, maximum: 240 },
    size: schemaObject(
      {
        width: { type: "integer", minimum: 1, maximum: 16384 },
        height: { type: "integer", minimum: 1, maximum: 16384 },
      },
      ["width", "height"],
    ),
    background: schemaString(64),
    palette: { enum: ["default", "viridis", "plasma", "colorblind", "mono"] },
    camera3d: schemaObject(
      {
        azimuthDeg: num,
        elevationDeg: { type: "number", minimum: -90, maximum: 90 },
        distance: { type: "number", exclusiveMinimum: 0 },
      },
      ["azimuthDeg", "elevationDeg", "distance"],
    ),
    parameters: {
      type: "array",
      items: parameter,
      maxItems: GENERATION_LIMITS.maxParameters,
    },
    timeline: schemaObject(
      {
        duration: {
          type: "number",
          exclusiveMinimum: 0,
          maximum: GENERATION_LIMITS.maxDurationSeconds,
        },
        tempo: { type: "number", minimum: 0.25, maximum: 2 },
        tracks: { type: "array", items: track, maxItems: GENERATION_LIMITS.maxTracks },
      },
      ["duration"],
    ),
    nodes: { type: "array", items: sceneNodeJsonSchema, maxItems: GENERATION_LIMITS.maxNodes },
  },
  ["version", "id", "title", "size", "timeline"],
);
