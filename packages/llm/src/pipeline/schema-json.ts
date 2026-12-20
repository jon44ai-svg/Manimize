import { PIPELINE_CONFIG } from "./config.js";
import { schemaObject, type JsonSchema } from "./json-schema-helpers.js";
import { sceneJsonSchema } from "./scene-schema-json.js";
import {
  artifactEnvelopeJsonSchema,
  artifactPatchEnvelopeJsonSchema,
} from "./artifact-schema-json.js";

export { sceneJsonSchema } from "./scene-schema-json.js";
export { artifactJsonSchema } from "./artifact-schema-json.js";
export type { JsonSchema } from "./json-schema-helpers.js";

/** Patch/text/envelope schemas; scene schema lives in scene-schema-json.ts. */

const patchOp: JsonSchema = {
  oneOf: [
    schemaObject(
      { op: { enum: ["add", "replace", "test"] }, path: { type: "string" }, value: {} },
      ["op", "path", "value"],
    ),
    schemaObject({ op: { const: "remove" }, path: { type: "string" } }, ["op", "path"]),
    schemaObject(
      { op: { enum: ["move", "copy"] }, path: { type: "string" }, from: { type: "string" } },
      ["op", "path", "from"],
    ),
  ],
};

export const patchOpsJsonSchema: JsonSchema = {
  type: "array",
  items: patchOp,
  minItems: 1,
  maxItems: PIPELINE_CONFIG.maxPatchOps,
};

const textEnvelope = (kind: string): JsonSchema =>
  schemaObject(
    {
      kind: { const: kind },
      text: { type: "string", minLength: 1, maxLength: PIPELINE_CONFIG.maxTextChars },
    },
    ["kind", "text"],
  );

/** The envelope schema passed to structured-output providers. */
const pythonEnvelope = schemaObject(
  {
    kind: { const: "python" },
    code: { type: "string", minLength: 1, maxLength: PIPELINE_CONFIG.maxPythonCodeChars },
    note: { type: "string", maxLength: PIPELINE_CONFIG.maxTextChars },
  },
  ["kind", "code"],
);

/** Envelope schema; the python variant appears only with a sandbox wired. */
export function envelopeJsonSchemaFor(pythonEnabled: boolean): JsonSchema {
  return {
    oneOf: [
      schemaObject({ kind: { const: "scene" }, scene: sceneJsonSchema }, ["kind", "scene"]),
      schemaObject(
        {
          kind: { const: "patch" },
          ops: patchOpsJsonSchema,
          note: { type: "string", maxLength: PIPELINE_CONFIG.maxTextChars },
        },
        ["kind", "ops"],
      ),
      artifactEnvelopeJsonSchema,
      artifactPatchEnvelopeJsonSchema,
      textEnvelope("explain"),
      textEnvelope("clarify"),
      ...(pythonEnabled ? [pythonEnvelope] : []),
    ],
  };
}

export const envelopeJsonSchema: JsonSchema = envelopeJsonSchemaFor(false);

export const ENVELOPE_SCHEMA_NAME = "manimize_envelope";
