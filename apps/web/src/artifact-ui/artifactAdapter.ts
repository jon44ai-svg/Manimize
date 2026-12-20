import {
  parseArtifactFileLocal,
  previewArtifactLocal,
  saveArtifactFileLocal,
  serializeArtifactFileLocal,
} from "./artifactFileLocal";
import { sampleArtifact } from "./sampleArtifact";
import type {
  Artifact,
  ArtifactAdapter,
  PromptLayerView,
  PromptLayersInput,
} from "./artifactTypes";

export type {
  Artifact,
  ArtifactAdapter,
  ArtifactBlock,
  ArtifactDiagramBlock,
  ArtifactFileParseResult,
  ArtifactPreview,
  ArtifactTextBlock,
  PromptLayersInput,
  PromptLayerView,
  SaveArtifactFileResult,
} from "./artifactTypes";
export { ARTIFACT_FILE_EXTENSION } from "./artifactFileLocal";

/**
 * ADAPTER SEAM (wave3 stream D) — the only module the integrator rewires.
 *
 * Stream C (artifact core, built in parallel) owns the real artifact
 * types, the .manimize.json file format, prompt-layer assembly
 * (system -> custom user -> artifact prompt -> context) and
 * conversation.artifact persistence. That code is not on this branch
 * yet, so the UI consumes the mirrored ArtifactAdapter interface
 * (artifactTypes.ts) and this file wires a temporary local version:
 * - artifactForConversation: null in production; a sample artifact only
 *   behind ?artifactSample=1 (dev/e2e fixture, never a default).
 *   Integrator: return conversation.artifact.
 * - serialize/parse/preview/save: artifactFileLocal.ts (download anchor
 *   for save). Integrator: stream C file format + stream A save port.
 * - promptLayers: layer order + real sizes for custom/artifact/context;
 *   the system layer is a labeled placeholder. Integrator: stream C's
 *   assembled layers.
 * Everything else in artifact-ui/ imports from here only.
 */

/** Query param gating the dev/e2e sample artifact (never production). */
export const ARTIFACT_SAMPLE_PARAM = "artifactSample";
const LAYER_PREVIEW_MAX_CHARS = 160;
const SYSTEM_LAYER_PLACEHOLDER =
  "Built-in system prompt (placeholder in this build; artifact core supplies the real text).";

let blockIdCounter = 0;

function newBlockId(): string {
  blockIdCounter += 1;
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${blockIdCounter}`;
  return `block-${random}`;
}

function layerView(name: string, text: string, emptyPreview: string): PromptLayerView {
  const preview =
    text.length === 0
      ? emptyPreview
      : text.length > LAYER_PREVIEW_MAX_CHARS
        ? `${text.slice(0, LAYER_PREVIEW_MAX_CHARS)}…`
        : text;
  return { name, chars: text.length, preview };
}

function promptLayers(input: PromptLayersInput): readonly PromptLayerView[] {
  return [
    layerView("System prompt", SYSTEM_LAYER_PLACEHOLDER, SYSTEM_LAYER_PLACEHOLDER),
    layerView("Your custom prompt", input.customUserPrompt, "(empty — set it in Settings)"),
    layerView(
      "Artifact prompt",
      input.artifactPrompt ?? "",
      "(empty — set it in the artifact panel)",
    ),
    layerView("Conversation context", input.contextPreview, "(no conversation context yet)"),
  ];
}

function artifactForConversation(conversationId: string | null): Artifact | null {
  void conversationId; // Integrator: look up conversation.artifact by id.
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  return params.get(ARTIFACT_SAMPLE_PARAM) === "1" ? sampleArtifact() : null;
}

export const artifactAdapter: ArtifactAdapter = {
  artifactForConversation,
  serializeArtifactFile: serializeArtifactFileLocal,
  parseArtifactFile: (text) => parseArtifactFileLocal(text, newBlockId),
  previewArtifact: previewArtifactLocal,
  saveArtifactFile: saveArtifactFileLocal,
  promptLayers,
  newBlockId,
};
