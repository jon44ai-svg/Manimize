import { useState } from "react";
import type { Artifact } from "./artifactAdapter";
import { NarrationBlockEditor } from "./narrationBlockEditor";
import { wordsPerMinuteForRate } from "../platform/speechText";
import { useNarration } from "./narrationHook";
import { narrationCues } from "./narrationScript";
import { NarrationVoiceControls } from "./narrationVoiceControls";
import "./narration.css";

/**
 * Narration play-through panel mounted in the artifact view: transport
 * controls, engine/voice settings, and per-block script editors.
 * Export honesty: TTS audio cannot be captured reliably in-browser,
 * so the export path is the script (.txt) / subtitles (.srt) —
 * narrationScript.ts, wired into export by the export stream.
 */

export function NarrationPanel(props: {
  readonly artifact: Artifact;
  onArtifactChange(artifact: Artifact): void;
}) {
  const narration = useNarration(props.artifact);
  const [scriptsOpen, setScriptsOpen] = useState(false);
  const { state, voice } = narration;
  const engineReady = voice.ttsStatus?.available === true;
  const textBlocks = props.artifact.blocks.filter((block) => block.kind === "text");
  const cues = narrationCues(props.artifact, {
    wordsPerMinute: wordsPerMinuteForRate(voice.settings.rate),
    diagramDwellSeconds: voice.settings.diagramDwellSeconds,
  });
  const estimatedSeconds = cues.length === 0 ? 0 : (cues[cues.length - 1]?.endSeconds ?? 0);
  const statusText =
    state.phase === "playing"
      ? `Narrating block ${state.index + 1} of ${props.artifact.blocks.length}…`
      : state.phase === "paused"
        ? `Paused at block ${state.index + 1}.`
        : state.phase === "finished"
          ? "Narration finished."
          : state.phase === "error"
            ? `Narration stopped: ${state.message}`
            : "Ready to narrate this artifact.";
  return (
    <section className="narration-panel" data-testid="narration-panel" aria-label="Narration">
      <div className="narration-head">
        <span className="narration-kicker">Narration</span>
        <span className="narration-engine" data-testid="narration-engine">
          {voice.ttsStatus === null ? "Checking speech engine…" : voice.ttsStatus.label}
        </span>
        <span className="narration-status" data-testid="narration-status">
          {statusText} (≈{Math.round(estimatedSeconds)}s at current rate, estimated)
        </span>
      </div>
      <div className="narration-transport">
        {state.phase === "playing" ? (
          <button type="button" data-testid="narration-pause" onClick={narration.pause}>
            Pause
          </button>
        ) : state.phase === "paused" ? (
          <button type="button" data-testid="narration-resume" onClick={narration.resume}>
            Resume
          </button>
        ) : (
          <button
            type="button"
            data-testid="narration-play"
            disabled={!engineReady}
            onClick={narration.play}
          >
            ▶ Play narration
          </button>
        )}
        <button
          type="button"
          data-testid="narration-previous"
          disabled={state.phase !== "playing" && state.phase !== "paused"}
          onClick={narration.previous}
        >
          ⏮ Previous
        </button>
        <button
          type="button"
          data-testid="narration-next"
          disabled={state.phase !== "playing" && state.phase !== "paused"}
          onClick={narration.next}
        >
          Next ⏭
        </button>
        <button
          type="button"
          data-testid="narration-stop"
          disabled={state.phase === "idle"}
          onClick={narration.stop}
        >
          Stop
        </button>
        <button
          type="button"
          data-testid="narration-scripts-toggle"
          aria-expanded={scriptsOpen}
          onClick={() => setScriptsOpen(!scriptsOpen)}
        >
          {scriptsOpen ? "Hide voice & scripts" : "Voice & scripts"}
        </button>
      </div>
      {scriptsOpen && (
        <NarrationVoiceControls
          settings={voice.settings}
          update={voice.update}
          voices={voice.voices}
          status={voice.ttsStatus}
          idPrefix="narration-voice"
        />
      )}
      {scriptsOpen &&
        textBlocks.map((block) => (
          <NarrationBlockEditor
            key={block.id}
            artifact={props.artifact}
            block={block}
            onArtifactChange={props.onArtifactChange}
          />
        ))}
      {scriptsOpen && (
        <p className="narration-export-note">
          Narration audio itself can&apos;t be captured reliably in the browser, so exports carry
          the narration script (.txt) and timed subtitles (.srt, estimated timings) instead of a
          voice track.
        </p>
      )}
    </section>
  );
}
