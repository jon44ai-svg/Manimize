import { z } from "zod";
import { idSchema, sceneSchema } from "./schema.js";
import { validateScene } from "./validate.js";

/**
 * Artifact: an ordered document of diagram blocks (Scene IR) and text
 * blocks (markdown), plus a per-artifact prompt injected into generation
 * after the system and custom-user prompt layers (docs/ARTIFACT.md).
 * Lives in @manimize/ir because it embeds Scene; llm and web depend on
 * ir, never the reverse. Schemas strip unknown fields (tolerant import);
 * nested scene objects stay strict via sceneSchema.
 */

export const ARTIFACT_SCHEMA_VERSION = 1 as const;

export const ARTIFACT_LIMITS = {
  maxBlocks: 50,
  maxDiagrams: 20,
  maxTitleChars: 300,
  maxBlockTitleChars: 200,
  maxMarkdownChars: 20_000,
  maxNarrationChars: 20_000,
  maxTotalMarkdownChars: 100_000,
  maxArtifactPromptChars: 4_000,
} as const;

const isoTimestampSchema = z
  .string()
  .max(64)
  .refine((value) => !Number.isNaN(Date.parse(value)), "must be an ISO-8601 timestamp");

export const diagramBlockSchema = z.object({
  kind: z.literal("diagram"),
  id: idSchema,
  title: z.string().min(1).max(ARTIFACT_LIMITS.maxBlockTitleChars).optional(),
  scene: sceneSchema,
});
export type DiagramBlock = z.infer<typeof diagramBlockSchema>;

export const textBlockSchema = z.object({
  kind: z.literal("text"),
  id: idSchema,
  markdown: z.string().max(ARTIFACT_LIMITS.maxMarkdownChars),
  /**
   * Spoken narration script for this block (wave 4). Absent means
   * "derive from markdown at playback"; the key stays absent (never
   * undefined/null) so pre-narration artifacts hash identically.
   */
  narration: z.string().max(ARTIFACT_LIMITS.maxNarrationChars).optional(),
});
export type TextBlock = z.infer<typeof textBlockSchema>;

export const artifactBlockSchema = z.discriminatedUnion("kind", [
  diagramBlockSchema,
  textBlockSchema,
]);
export type ArtifactBlock = z.infer<typeof artifactBlockSchema>;

export const artifactSchema = z.object({
  schemaVersion: z.literal(ARTIFACT_SCHEMA_VERSION),
  id: idSchema,
  title: z.string().min(1).max(ARTIFACT_LIMITS.maxTitleChars),
  /** Standing per-artifact generation instruction; "" means none. */
  artifactPrompt: z.string().max(ARTIFACT_LIMITS.maxArtifactPromptChars).default(""),
  blocks: z.array(artifactBlockSchema).min(1).max(ARTIFACT_LIMITS.maxBlocks),
  metadata: z.object({ createdAt: isoTimestampSchema, updatedAt: isoTimestampSchema }),
});
export type Artifact = z.infer<typeof artifactSchema>;
export type ArtifactMetadata = Artifact["metadata"];

export type ArtifactIssueCode =
  | "schema"
  | "duplicate_block_id"
  | "invalid_scene"
  | "too_many_diagrams"
  | "markdown_too_large";

export interface ArtifactIssue {
  readonly code: ArtifactIssueCode;
  readonly path: string;
  readonly message: string;
}

export type ArtifactValidationResult =
  | { readonly ok: true; readonly artifact: Artifact }
  | { readonly ok: false; readonly issues: readonly ArtifactIssue[] };

function semanticIssues(artifact: Artifact): ArtifactIssue[] {
  const issues: ArtifactIssue[] = [];
  const seen = new Set<string>();
  let diagrams = 0;
  let markdownChars = 0;
  artifact.blocks.forEach((block, index) => {
    if (seen.has(block.id)) {
      issues.push({
        code: "duplicate_block_id",
        path: `blocks[${index}].id`,
        message: `duplicate block id "${block.id}"`,
      });
    }
    seen.add(block.id);
    if (block.kind === "text") markdownChars += block.markdown.length;
    if (block.kind === "diagram") {
      diagrams += 1;
      const checked = validateScene(block.scene);
      if (!checked.ok) {
        for (const entry of checked.error.issues) {
          issues.push({
            code: "invalid_scene",
            path: `blocks[${index}].scene.${entry.path}`,
            message: entry.message,
          });
        }
      }
    }
  });
  if (diagrams > ARTIFACT_LIMITS.maxDiagrams) {
    issues.push({
      code: "too_many_diagrams",
      path: "blocks",
      message: `${diagrams} diagrams, over the cap of ${ARTIFACT_LIMITS.maxDiagrams}`,
    });
  }
  if (markdownChars > ARTIFACT_LIMITS.maxTotalMarkdownChars) {
    issues.push({
      code: "markdown_too_large",
      path: "blocks",
      message: `total markdown ${markdownChars} chars, over the cap of ${ARTIFACT_LIMITS.maxTotalMarkdownChars}`,
    });
  }
  return issues;
}

/** Validate unknown input (file import, LLM output, storage). Never throws. */
export function validateArtifact(input: unknown): ArtifactValidationResult {
  const parsed = artifactSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((entry) => ({
        code: "schema" as const,
        path: entry.path.length === 0 ? "$" : entry.path.join("."),
        message: entry.message,
      })),
    };
  }
  const issues = semanticIssues(parsed.data);
  return issues.length > 0 ? { ok: false, issues } : { ok: true, artifact: parsed.data };
}
