import { useState } from "react";
import { MarkdownText } from "../chat/MarkdownText";
import type { ArtifactBlock, ArtifactTextBlock as TextBlock } from "./artifactAdapter";

/** Text block body: safe markdown+KaTeX render, textarea edit. */
export function ArtifactTextBlock(props: {
  readonly block: TextBlock;
  onChange(block: ArtifactBlock): void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(props.block.markdown);
  if (!editing) {
    return (
      <div className="artifact-text-body">
        <MarkdownText text={props.block.markdown} />
        <button
          type="button"
          data-testid={`artifact-text-edit-${props.block.id}`}
          onClick={() => {
            setDraft(props.block.markdown);
            setEditing(true);
          }}
        >
          Edit text
        </button>
      </div>
    );
  }
  return (
    <div className="artifact-text-body">
      <textarea
        className="artifact-text-editor"
        data-testid={`artifact-text-input-${props.block.id}`}
        aria-label="Text block markdown"
        rows={6}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="artifact-actions">
        <button
          type="button"
          data-testid={`artifact-text-save-${props.block.id}`}
          onClick={() => {
            props.onChange({ ...props.block, markdown: draft });
            setEditing(false);
          }}
        >
          Done
        </button>
        <button type="button" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
