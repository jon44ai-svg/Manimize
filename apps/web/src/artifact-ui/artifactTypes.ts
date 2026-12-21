import type { Scene } from "@manimize/ir";

/**
 * Mirrored artifact types (wave3 stream D). Stream C owns the real
 * definitions; the integrator replaces these with stream C's types and
 * the UI keeps compiling against the same shapes. Import via
 * artifactAdapter.ts, not from here directly.
 */

export interface ArtifactTextBlock {
  readonly kind: "text";
  readonly id: string;
  readonly markdown: string;
  /** Spoken narration script (wave 4); absent = derive from markdown. */
  readonly narration?: string;
}

export interface ArtifactDiagramBlock {
  readonly kind: "diagram";
  readonly id: string;
  /** Diagram name shown in nav/headers; kept in sync with scene.title. */
  readonly title: string;
  readonly scene: Scene;
}

export type ArtifactBlock = ArtifactTextBlock | ArtifactDiagramBlock;

export interface Artifact {
  readonly id: string;
  readonly title: string;
  /** Per-artifact instructions, layered after the custom user prompt. */
  readonly prompt: string;
  readonly blocks: readonly ArtifactBlock[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ArtifactPreview {
  readonly title: string;
  readonly diagramCount: number;
  readonly textBlockCount: number;
  readonly blockCount: number;
}

export interface PromptLayerView {
  readonly name: string;
  readonly chars: number;
  readonly preview: string;
}

export interface PromptLayersInput {
  readonly customUserPrompt: string;
  readonly artifactPrompt: string | null;
  readonly contextPreview: string;
}

export type ArtifactFileParseResult =
  | { readonly ok: true; readonly artifact: Artifact; readonly preview: ArtifactPreview }
  | { readonly ok: false; readonly error: string };

export type SaveArtifactFileResult =
  | { readonly ok: true; readonly filename: string }
  | { readonly ok: false; readonly error: string };

/** The exact surface the artifact UI consumes; see artifactAdapter.ts. */
export interface ArtifactAdapter {
  artifactForConversation(conversationId: string | null): Artifact | null;
  serializeArtifactFile(artifact: Artifact): Promise<{ filename: string; contents: string }>;
  parseArtifactFile(text: string): Promise<ArtifactFileParseResult>;
  previewArtifact(artifact: Artifact): ArtifactPreview;
  saveArtifactFile(artifact: Artifact): Promise<SaveArtifactFileResult>;
  promptLayers(input: PromptLayersInput): readonly PromptLayerView[];
  newBlockId(): string;
}
