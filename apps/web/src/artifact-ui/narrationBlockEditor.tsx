import { markdownToSpokenText } from "../platform/speechText";
import type { Artifact, ArtifactTextBlock } from "./artifactAdapter";
import { replaceBlock } from "./artifactBlocks";

/**
 * Per-text-block narration script editor: shows the derived spoken
 * text as placeholder; typing stores an explicit `narration` on the
 * block (persisted + exported in the artifact file), clearing /
 * "Use block text" removes it so derivation resumes.
 */

export function NarrationBlockEditor(props: {
  readonly artifact: Artifact;
  readonly block: ArtifactTextBlock;
  onArtifactChange(artifact: Artifact): void;
}) {
  const { block } = props;
  const derived = markdownToSpokenText(block.markdown);
  const setNarration = (narration: string | null): void => {
    const next: ArtifactTextBlock =
      narration === null
        ? { kind: "text", id: block.id, markdown: block.markdown }
        : { ...block, narration };
    props.onArtifactChange(replaceBlock(props.artifact, next));
  };
  return (
    <div className="narration-block-editor">
      <label htmlFor={`narration-input-${block.id}`}>
        Narration script{block.narration === undefined ? " (derived from text)" : ""}
      </label>
      <textarea
        id={`narration-input-${block.id}`}
        data-testid={`narration-input-${block.id}`}
        rows={3}
        value={block.narration ?? ""}
        placeholder={derived.length > 0 ? derived : "Nothing speakable in this block yet."}
        onChange={(event) => setNarration(event.target.value)}
      />
      {block.narration !== undefined && (
        <button
          type="button"
          data-testid={`narration-reset-${block.id}`}
          onClick={() => setNarration(null)}
        >
          Use block text instead
        </button>
      )}
    </div>
  );
}
