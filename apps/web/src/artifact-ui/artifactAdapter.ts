import {
  artifactFileName,
  artifactPreview,
  parseArtifactFile as parseCoreArtifactFile,
  serializeArtifactFile as serializeCoreArtifactFile,
} from "@manimize/ir";
import { assemblePromptLayers, buildSystemPrompt } from "@manimize/llm";
import { datedExportFilename, saveFile, showToast, toastForSaveResult } from "../platform/index";
import { fromUiArtifact, toUiArtifact } from "./artifactConvert";
import { sampleArtifact } from "./sampleArtifact";

export { fromUiArtifact, toUiArtifact } from "./artifactConvert";
import type {
  Artifact,
  ArtifactAdapter,
  ArtifactPreview,
  PromptLayerView,
  PromptLayersInput,
} from "./artifactTypes";

export type {
  Artifact,
  ArtifactBlock,
  ArtifactDiagramBlock,
  ArtifactPreview,
  ArtifactTextBlock,
} from "./artifactTypes";

/**
 * Adapter between artifact UI shapes and the core artifact model
 * (@manimize/ir), file format (.manimize.json with content hash +
 * secret scan), prompt layering (@manimize/llm assemblePromptLayers:
 * system -> custom user -> artifact prompt -> conversation) and the
 * platform save port (Android-safe export). UI imports only from here.
 */

const LAYER_PREVIEW_MAX_CHARS = 160;
const LAYER_ORDER = ["system", "custom-user", "artifact", "conversation"] as const;
const LAYER_LABELS: Readonly<Record<(typeof LAYER_ORDER)[number], string>> = {
  system: "System prompt",
  "custom-user": "Your custom prompt",
  artifact: "Artifact prompt",
  conversation: "Conversation context",
};

let blockIdCounter = 0;

function newBlockId(): string {
  blockIdCounter += 1;
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${blockIdCounter}`;
  return `block-${random}`;
}

function previewOf(ui: Artifact): ArtifactPreview {
  const core = artifactPreview(fromUiArtifact(ui));
  return {
    title: core.title,
    diagramCount: core.diagramCount,
    textBlockCount: core.textCount,
    blockCount: core.blockCount,
  };
}

function promptLayers(input: PromptLayersInput): readonly PromptLayerView[] {
  const layers = assemblePromptLayers({
    systemPrompt: buildSystemPrompt([], false),
    customUserPrompt: input.customUserPrompt,
    artifactPrompt: input.artifactPrompt,
    conversationContext: input.contextPreview,
  });
  return LAYER_ORDER.map((name) => {
    const layer = layers.find((entry) => entry.name === name);
    const raw = layer?.text ?? "";
    // Preview the instruction itself, not the layer header boilerplate.
    const splitAt = raw.indexOf("\n\n");
    const text = splitAt >= 0 && name !== "system" ? raw.slice(splitAt + 2) : raw;
    return {
      name: LAYER_LABELS[name],
      chars: layer?.chars ?? 0,
      preview:
        text.length === 0
          ? "(empty — layer omitted when sent)"
          : text.length > LAYER_PREVIEW_MAX_CHARS
            ? `${text.slice(0, LAYER_PREVIEW_MAX_CHARS)}…`
            : text,
    };
  });
}

export const artifactAdapter: ArtifactAdapter = {
  artifactForConversation: () => null,
  serializeArtifactFile: async (artifact) => {
    const core = fromUiArtifact(artifact);
    return {
      filename: artifactFileName(core),
      contents: await serializeCoreArtifactFile(core, new Date().toISOString()),
    };
  },
  parseArtifactFile: async (text) => {
    const parsed = await parseCoreArtifactFile(text);
    if (!parsed.ok) return { ok: false, error: parsed.message };
    const artifact = toUiArtifact(parsed.artifact);
    return { ok: true, artifact, preview: previewOf(artifact) };
  },
  previewArtifact: previewOf,
  saveArtifactFile: async (artifact) => {
    try {
      const file = await artifactAdapter.serializeArtifactFile(artifact);
      // Core names it <slug>.manimize.json; add the export date so
      // repeat exports never collide in Downloads.
      const filename = datedExportFilename(artifact.title, "manimize.json", new Date());
      const result = await saveFile({
        filename,
        mimeType: "application/json",
        data: file.contents,
      });
      toastForSaveResult(result);
      return result.kind === "failed" || result.kind === "cancelled"
        ? { ok: false, error: result.detail }
        : { ok: true, filename };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      showToast("error", `Artifact export failed: ${message}`);
      return { ok: false, error: message };
    }
  },
  promptLayers,
  newBlockId,
};

/** Dev/e2e sample behind ?artifactSample=1; never a production default. */
export function sampleArtifactRequested(): boolean {
  return (
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("artifactSample") === "1"
  );
}

export { sampleArtifact };
