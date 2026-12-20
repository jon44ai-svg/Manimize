export interface ArtifactPromptEditorProps {
  readonly prompt: string;
  onPromptChange(prompt: string): void;
}

/**
 * Per-artifact prompt, saved with the artifact. The copy spells out the
 * layering order the model sees: system -> your custom prompt (Settings)
 * -> this artifact prompt -> conversation context.
 */
export function ArtifactPromptEditor(props: ArtifactPromptEditorProps) {
  return (
    <section className="artifact-prompt-editor" aria-label="Artifact prompt">
      <h3>Artifact prompt</h3>
      <p className="artifact-layering-note">
        Instructions for this artifact only. When the model runs, prompts layer in this order:
        built-in system prompt, then your custom prompt from Settings, then this artifact prompt,
        then the conversation context. Later layers refine earlier ones.
      </p>
      <textarea
        data-testid="artifact-prompt-input"
        aria-label="Artifact prompt"
        rows={4}
        placeholder="e.g. Keep explanations short and always label the radius."
        value={props.prompt}
        onChange={(event) => props.onPromptChange(event.target.value)}
      />
      <p className="artifact-prompt-meta">{props.prompt.length} chars · saved with this artifact</p>
    </section>
  );
}
