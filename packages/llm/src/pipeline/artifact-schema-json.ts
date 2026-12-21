import { ARTIFACT_LIMITS } from "@manimize/ir";
import { PIPELINE_CONFIG } from "./config.js";
import { schemaId, schemaObject, type JsonSchema } from "./json-schema-helpers.js";
import { sceneJsonSchema } from "./scene-schema-json.js";

/** JSON Schemas for the artifact / artifact-patch envelope variants. */

const narration = { type: "string", maxLength: PIPELINE_CONFIG.maxNarrationChars };

const textBlock: JsonSchema = schemaObject(
  {
    kind: { const: "text" },
    id: schemaId,
    markdown: { type: "string", minLength: 1, maxLength: ARTIFACT_LIMITS.maxMarkdownChars },
    narration,
  },
  ["kind", "id", "markdown"],
);

const diagramBlock: JsonSchema = schemaObject(
  {
    kind: { const: "diagram" },
    id: schemaId,
    title: { type: "string", maxLength: ARTIFACT_LIMITS.maxBlockTitleChars },
    scene: sceneJsonSchema,
  },
  ["kind", "id", "scene"],
);

export const artifactJsonSchema: JsonSchema = schemaObject(
  {
    title: { type: "string", minLength: 1, maxLength: ARTIFACT_LIMITS.maxTitleChars },
    artifactPrompt: { type: "string", maxLength: ARTIFACT_LIMITS.maxArtifactPromptChars },
    blocks: {
      type: "array",
      items: { oneOf: [diagramBlock, textBlock] },
      minItems: 1,
      maxItems: ARTIFACT_LIMITS.maxBlocks,
    },
  },
  ["title", "blocks"],
);

const markdown = { type: "string", minLength: 1, maxLength: ARTIFACT_LIMITS.maxMarkdownChars };
const blockTitle = { type: "string", maxLength: ARTIFACT_LIMITS.maxBlockTitleChars };
const blockIndex = { type: "integer", minimum: 0 };

const artifactOp: JsonSchema = {
  oneOf: [
    schemaObject(
      {
        op: { const: "add-diagram" },
        blockId: schemaId,
        title: blockTitle,
        scene: sceneJsonSchema,
        index: blockIndex,
      },
      ["op", "blockId", "scene"],
    ),
    schemaObject(
      {
        op: { const: "edit-diagram" },
        blockId: schemaId,
        title: blockTitle,
        scene: sceneJsonSchema,
      },
      ["op", "blockId", "scene"],
    ),
    schemaObject(
      { op: { const: "add-text" }, blockId: schemaId, markdown, narration, index: blockIndex },
      ["op", "blockId", "markdown"],
    ),
    schemaObject({ op: { const: "edit-text" }, blockId: schemaId, markdown, narration }, [
      "op",
      "blockId",
      "markdown",
    ]),
    schemaObject({ op: { const: "remove-block" }, blockId: schemaId }, ["op", "blockId"]),
    schemaObject({ op: { const: "move-block" }, blockId: schemaId, index: blockIndex }, [
      "op",
      "blockId",
      "index",
    ]),
    schemaObject(
      {
        op: { const: "set-title" },
        title: { type: "string", maxLength: ARTIFACT_LIMITS.maxTitleChars },
      },
      ["op", "title"],
    ),
    schemaObject(
      {
        op: { const: "set-artifact-prompt" },
        artifactPrompt: { type: "string", maxLength: ARTIFACT_LIMITS.maxArtifactPromptChars },
      },
      ["op", "artifactPrompt"],
    ),
  ],
};

export const artifactEnvelopeJsonSchema: JsonSchema = schemaObject(
  {
    kind: { const: "artifact" },
    artifact: artifactJsonSchema,
    note: { type: "string", maxLength: PIPELINE_CONFIG.maxTextChars },
  },
  ["kind", "artifact"],
);

export const artifactPatchEnvelopeJsonSchema: JsonSchema = schemaObject(
  {
    kind: { const: "artifact-patch" },
    ops: {
      type: "array",
      items: artifactOp,
      minItems: 1,
      maxItems: PIPELINE_CONFIG.maxArtifactOps,
    },
    note: { type: "string", maxLength: PIPELINE_CONFIG.maxTextChars },
  },
  ["kind", "ops"],
);
