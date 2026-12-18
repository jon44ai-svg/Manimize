import { useState } from "react";
import type { Scene } from "@manimize/ir";
import type { DecisionLogEntry } from "@manimize/llm";

export interface InspectorPanelProps {
  readonly scene: Scene;
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly templateHint: string | null;
}

function probabilityLabel(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}

/** Read-only scene JSON, template hint, and the decision-point log. */
export function InspectorPanel(props: InspectorPanelProps) {
  const [copied, setCopied] = useState(false);
  const sceneJson = JSON.stringify(props.scene, null, 2);

  const copyJson = () => {
    void navigator.clipboard
      .writeText(sceneJson)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1_500);
      })
      .catch(() => setCopied(false));
  };

  return (
    <section className="inspector-panel" aria-label="Inspector">
      <div className="inspector-head">
        <h2>Inspector</h2>
        <button type="button" data-testid="copy-scene-json" onClick={copyJson}>
          {copied ? "Copied" : "Copy JSON"}
        </button>
      </div>
      <p className="template-hint" data-testid="template-hint">
        {props.templateHint === null
          ? "No template hint yet — the decision model suggests one after a generation."
          : `Template hint: ${props.templateHint}`}
      </p>
      <h3>Scene JSON</h3>
      <pre className="inspector-json" data-testid="inspector-json">
        {sceneJson}
      </pre>
      <h3>Decision log</h3>
      <div className="decision-log" data-testid="decision-log">
        {props.decisionLog.length === 0 && (
          <p className="decision-log-empty">
            No decisions yet. Routing, template ranking, repair, and quality checks will appear here
            with their probabilities.
          </p>
        )}
        {props.decisionLog.map((entry) => (
          <article key={entry.id} className="decision-entry">
            <header>
              <strong>{entry.point}</strong>
              <span>
                {entry.source === "jev" ? "decision model" : "heuristic fallback"} ·{" "}
                {entry.latencyMs.toFixed(0)}ms
              </span>
            </header>
            <p>{entry.summary}</p>
            {Object.keys(entry.probabilities).length > 0 && (
              <ul className="decision-probabilities">
                {Object.entries(entry.probabilities).map(([label, probability]) => (
                  <li key={label}>
                    <span>{label}</span>
                    <span className="decision-bar" aria-hidden="true">
                      <span
                        className="decision-bar-fill"
                        style={{ width: probabilityLabel(probability) }}
                      />
                    </span>
                    <span>{probabilityLabel(probability)}</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
