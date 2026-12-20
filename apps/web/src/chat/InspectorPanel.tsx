import { copyText, showToast } from "../platform/index";
import { useEffect, useState } from "react";
import { hashScene, type Scene } from "@manimize/ir";
import type { DecisionLogEntry } from "@manimize/llm";
import { PromptLayersView } from "../artifact-ui/PromptLayersView";
import { LogsPanel } from "../logs";
import { DecisionLogView } from "./settings-ui/DecisionLogView";
import { decisionModeFromLog } from "./settings-ui/inspectorModel";
import "./inspector.css";
/** Session usage; absent costUsd/reasoningTokens render as "—", not zero. */
export interface InspectorUsageView {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly costUsd?: number | null;
  readonly reasoningTokens?: number | null;
}

export interface InspectorPanelProps {
  readonly scene: Scene;
  readonly decisionLog: readonly DecisionLogEntry[];
  readonly templateHint: string | null;
  /** Additive (stream J): "Provider · model"; coordinator passes it from session settings. */
  readonly providerLabel?: string;
  /** Additive (stream J): session usage; coordinator passes session.usage. */
  readonly usage?: InspectorUsageView | null;
  /** Additive (stream J): plain-language decision mode from settings. */
  readonly decisionModeLabel?: string;
  /** Additive (wave3 stream D): current artifact prompt, null if none. */
  readonly artifactPrompt?: string | null;
  readonly customUserPrompt?: string;
  /** Additive (wave3 stream D): latest conversation context text. */
  readonly contextPreview?: string;
}

const PHONE_MAX_WIDTH_PX = 760;
const SHORT_HASH_LENGTH = 8;

function tokenLabel(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : value.toLocaleString();
}

function costLabel(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `$${value.toFixed(4)}`;
}

/**
 * Inspector, summary first: scene identity, provider/model, session
 * tokens/cost and decision mode up top; grouped decision log next; raw
 * scene JSON collapsed (by default on phone, open on desktop).
 */
export function InspectorPanel(props: InspectorPanelProps) {
  const [copied, setCopied] = useState(false);
  const [shortHash, setShortHash] = useState<string | null>(null);
  const [jsonOpen, setJsonOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth > PHONE_MAX_WIDTH_PX,
  );
  const sceneJson = JSON.stringify(props.scene, null, 2);
  const usage = props.usage ?? null;

  useEffect(() => {
    let cancelled = false;
    hashScene(props.scene)
      .then((hash) => {
        if (!cancelled) setShortHash(hash.slice(0, SHORT_HASH_LENGTH));
      })
      .catch(() => {
        if (!cancelled) setShortHash(null);
      });
    return () => {
      cancelled = true;
    };
  }, [props.scene]);

  const copyJson = () => {
    void copyText(sceneJson).then((copiedOk) => {
      setCopied(copiedOk);
      showToast(
        copiedOk ? "success" : "error",
        copiedOk ? "Scene JSON copied." : "Copy failed: clipboard unavailable here.",
      );
      if (copiedOk) window.setTimeout(() => setCopied(false), 1_500);
    });
  };

  return (
    <section className="inspector-panel" aria-label="Inspector">
      <div className="inspector-head">
        <h2>Inspector</h2>
        <button type="button" data-testid="copy-scene-json" onClick={copyJson}>
          {copied ? "Copied" : "Copy JSON"}
        </button>
      </div>
      <dl className="inspector-summary" data-testid="inspector-summary">
        <div>
          <dt>Scene</dt>
          <dd>
            {props.scene.title}
            <span className="inspector-summary-meta">
              {" "}
              · #{shortHash ?? "…"} · {props.scene.nodes.length} nodes
            </span>
          </dd>
        </div>
        <div>
          <dt>Provider / model</dt>
          <dd>{props.providerLabel ?? "—"}</dd>
        </div>
        <div>
          <dt>Session tokens</dt>
          <dd>
            {tokenLabel(usage?.inputTokens)} in · {tokenLabel(usage?.outputTokens)} out
            {usage?.reasoningTokens !== undefined && usage.reasoningTokens !== null
              ? ` · ${tokenLabel(usage.reasoningTokens)} reasoning`
              : ""}
          </dd>
        </div>
        <div>
          <dt>Session cost</dt>
          <dd>{costLabel(usage?.costUsd)}</dd>
        </div>
        <div>
          <dt>Decisions</dt>
          <dd>{props.decisionModeLabel ?? decisionModeFromLog(props.decisionLog)}</dd>
        </div>
        <div>
          <dt>Template hint</dt>
          <dd data-testid="template-hint">{props.templateHint ?? "—"}</dd>
        </div>
      </dl>
      <PromptLayersView
        customUserPrompt={props.customUserPrompt ?? ""}
        artifactPrompt={props.artifactPrompt ?? null}
        contextPreview={props.contextPreview ?? ""}
      />
      <h3>Decision log</h3>
      <DecisionLogView decisionLog={props.decisionLog} />
      <LogsPanel />
      <details
        className="inspector-json-details"
        open={jsonOpen}
        onToggle={(event) => setJsonOpen(event.currentTarget.open)}
      >
        <summary>Scene JSON</summary>
        <pre className="inspector-json" data-testid="inspector-json">
          {sceneJson}
        </pre>
      </details>
    </section>
  );
}
