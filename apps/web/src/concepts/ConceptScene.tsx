import { useState } from "react";
import { defaultParams } from "@manimize/templates";
import { Stage } from "../stage";
import type { ConceptViz } from "./registry";

/**
 * One selected concept: the only place a scene renders (the list mounts
 * no canvas). Playback + sliders reuse Stage exactly as /scene does;
 * explanation and citation sit below the stage so a phone sees the
 * scene first. Parent keys this by concept id, resetting sliders.
 */
export function ConceptScene({ concept, onBack }: { concept: ConceptViz; onBack: () => void }) {
  const template = concept.template;
  const [params, setParams] = useState<Record<string, number>>(() =>
    defaultParams(template.params),
  );
  return (
    <section data-testid="concept-scene">
      <p>
        <button type="button" data-testid="concept-back" onClick={onBack}>
          ← All concepts
        </button>
      </p>
      <h2>{concept.concept}</h2>
      <p className="card-meta">
        {concept.paperTitle} ·{" "}
        <a href={`https://arxiv.org/abs/${concept.arxiv}`}>arXiv:{concept.arxiv}</a>
      </p>
      <Stage key={template.id} template={template} params={params} controls />
      <div className="sliders">
        {template.params.map((param) => (
          <label key={param.key} className="slider">
            <span>
              {param.label}: {(params[param.key] ?? param.default).toFixed(2)}
              {param.unit !== undefined ? ` ${param.unit}` : ""}
            </span>
            <input
              type="range"
              data-testid={`param-${param.key}`}
              aria-label={param.label}
              min={param.min}
              max={param.max}
              step={param.step}
              value={params[param.key] ?? param.default}
              onChange={(event) => {
                const value = Number(event.target.value);
                setParams((prev) => ({ ...prev, [param.key]: value }));
              }}
            />
          </label>
        ))}
      </div>
      <h3>What this shows</h3>
      <p data-testid="concept-explanation">{concept.explanation}</p>
      <p className="card-meta concept-citation" data-testid="concept-citation">
        {concept.paperTitle} — {concept.citation} · arXiv:{concept.arxiv}
      </p>
    </section>
  );
}
