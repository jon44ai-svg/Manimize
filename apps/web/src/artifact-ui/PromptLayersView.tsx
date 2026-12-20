import { artifactAdapter } from "./artifactAdapter";
import { useCustomUserPrompt } from "./useCustomUserPrompt";
import "./artifact.css";

export interface PromptLayersViewProps {
  /** Current artifact's prompt; null when the conversation has none. */
  readonly artifactPrompt: string | null;
  /** Latest conversation context text (e.g. last user message). */
  readonly contextPreview: string;
}

/**
 * Inspector: the prompt layers in the order the model sees them —
 * system -> custom user -> artifact prompt -> conversation context —
 * with each layer's size and a preview, from the adapter.
 */
export function PromptLayersView(props: PromptLayersViewProps) {
  const { prompt: customUserPrompt } = useCustomUserPrompt();
  const layers = artifactAdapter.promptLayers({
    customUserPrompt,
    artifactPrompt: props.artifactPrompt,
    contextPreview: props.contextPreview,
  });
  return (
    <section className="prompt-layers" data-testid="prompt-layers" aria-label="Prompt layers">
      <h3>Prompt layers</h3>
      <p className="prompt-layers-note">
        In the order sent to the model. The system layer is a placeholder in this build; artifact
        core supplies the real text.
      </p>
      <ol className="prompt-layers-list">
        {layers.map((layer) => (
          <li key={layer.name} data-testid="prompt-layer" data-layer-name={layer.name}>
            <div className="prompt-layer-head">
              <span className="prompt-layer-name">{layer.name}</span>
              <span className="prompt-layer-chars">{layer.chars} chars</span>
            </div>
            <p className="prompt-layer-preview">{layer.preview}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
