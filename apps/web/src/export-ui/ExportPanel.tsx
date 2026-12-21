import { useEffect, useRef, useState } from "react";
import { effectiveDurationSeconds, type Scene } from "@manimize/ir";
import type { ViewTransform } from "../chat/viewTransform";
import { showToast } from "../platform/index";
import { FORMAT_LABELS } from "./config";
import type { NarrationArtifactInput } from "../artifact-ui/narrationScript";
import { narrationAvailable, narrationTextsFor } from "./narrationExport";
import { useExportDownload } from "./useExportDownload";
import { ExportFields, NarrationToggle } from "./ExportFields";
import { ExportResultActions } from "./ExportResultActions";
import { ShareLinkSection } from "./ShareLinkSection";
import { defaultExportChoices, trimError, type ExportChoices } from "./settings";
import { useExportJob } from "./useExportJob";

/**
 * Unified export + share panel: format, size/fps, narration sidecars,
 * one primary Download (encode -> save via platform port -> toast),
 * cancel while encoding, re-download/manifest/share/share-link rows.
 * Phone: bottom sheet (chat.css). Never carries keys or chat text.
 */

export interface ExportPanelProps {
  readonly scene: Scene;
  readonly narrationArtifact?: NarrationArtifactInput | null;
  readonly params: Readonly<Record<string, number>>;
  readonly view: ViewTransform;
  readonly pngAtSeconds: number;
  onClose(): void;
}

export function ExportPanel(props: ExportPanelProps) {
  const duration = effectiveDurationSeconds(props.scene);
  const [choices, setChoices] = useState<ExportChoices>(() => defaultExportChoices(duration));
  const [includeNarration, setIncludeNarration] = useState(false);
  const job = useExportJob(true);
  const narration = narrationTextsFor(props.narrationArtifact ?? null);
  const canNarrate = narrationAvailable(narration);
  const panelRef = useRef<HTMLElement>(null);

  // Desktop card opens below the stage; phone sheet is fixed.
  useEffect(() => {
    if (window.matchMedia("(min-width: 761px)").matches) {
      panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, []);

  // A new scene resets the trim window to its full duration.
  const [previousDuration, setPreviousDuration] = useState(duration);
  if (duration !== previousDuration) {
    setPreviousDuration(duration);
    setChoices((prev) => ({ ...prev, trimStartSeconds: 0, trimEndSeconds: duration }));
  }

  const running = job.state.phase === "running";
  const invalidTrim = trimError(choices, duration);
  const engineMissing = job.supportProbed && job.support === null;
  const progress = job.state.phase === "running" ? job.state.progress : null;
  const progressPercent =
    progress !== null && progress.framesTotal > 0
      ? Math.round((progress.framesDone / progress.framesTotal) * 100)
      : 0;

  useExportDownload(job, props.scene.title, narration, includeNarration);
  const cancelExport = () => {
    job.cancel();
    showToast("info", "Export cancelled.");
  };

  return (
    <section
      ref={panelRef}
      className="export-panel"
      data-testid="export-panel"
      aria-label="Export and share"
    >
      <div className="export-panel-head">
        <h3>Export &amp; share</h3>
        <button type="button" data-testid="export-close" onClick={props.onClose}>
          Close
        </button>
      </div>
      {engineMissing && (
        <p className="export-error" data-testid="export-engine-missing">
          The export engine is unavailable in this build. Share links still work.
        </p>
      )}
      <ExportFields
        choices={choices}
        support={job.support}
        durationSeconds={duration}
        pngAtSeconds={props.pngAtSeconds}
        disabled={running}
        onChange={(patch) => setChoices((prev) => ({ ...prev, ...patch }))}
      />
      <NarrationToggle
        includeNarration={includeNarration}
        narrationAvailable={canNarrate}
        disabled={running}
        onChange={setIncludeNarration}
      />
      {invalidTrim !== null && <p className="export-error">{invalidTrim}</p>}
      {job.state.phase === "error" && (
        <p className="export-error" data-testid="export-error">
          {job.state.message}
        </p>
      )}
      {running && (
        <div className="export-progress-row">
          <progress
            data-testid="export-progress"
            max={100}
            value={progressPercent}
            aria-label="Export progress"
          />
          <span>
            {progress === null
              ? "Starting…"
              : `${progress.phase} ${progressPercent}% (${progress.framesDone}/${progress.framesTotal} frames)`}
          </span>
        </div>
      )}
      <div className="export-actions">
        {!running && (
          <button
            type="button"
            data-testid="export-start"
            disabled={invalidTrim !== null || engineMissing}
            onClick={() =>
              job.start({
                scene: props.scene,
                params: props.params,
                view: props.view,
                choices,
                pngAtSeconds: props.pngAtSeconds,
              })
            }
          >
            Download {FORMAT_LABELS[choices.format]}
          </button>
        )}
        {running && (
          <button type="button" data-testid="export-cancel" onClick={cancelExport}>
            Cancel export
          </button>
        )}
        {job.state.phase === "done" && <ExportResultActions result={job.state.result} />}
      </div>
      <ShareLinkSection scene={props.scene} />
    </section>
  );
}
