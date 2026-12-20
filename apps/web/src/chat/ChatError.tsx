import { LogExportButton } from "../logs";
import type { GenerationErrorView } from "./types";

export interface ChatErrorProps {
  readonly error: GenerationErrorView;
  /** Last user prompt to re-send, or null when the error has no prompt. */
  readonly retryPrompt: string | null;
  readonly generating: boolean;
  onRetry(prompt: string): void;
}

/** Failed-turn error box: provider detail, Retry, one-tap log export. */
export function ChatError(props: ChatErrorProps) {
  const retryPrompt = props.retryPrompt;
  return (
    <div className="chat-error" data-testid="generation-error" role="alert">
      <p>{props.error.message}</p>
      {props.error.rawText !== null && (
        <details>
          <summary>Raw model output</summary>
          <pre>{props.error.rawText}</pre>
        </details>
      )}
      <LogExportButton
        pendingEntry={{ kind: "error", outcome: "failed", message: props.error.message }}
      />
      {retryPrompt !== null && (
        <button
          type="button"
          data-testid="chat-retry"
          className="chat-retry"
          disabled={props.generating}
          onClick={() => props.onRetry(retryPrompt)}
        >
          Retry
        </button>
      )}
    </div>
  );
}
