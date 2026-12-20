import { useEffect, useRef, useState } from "react";
import { effectiveDurationSeconds, type Scene } from "@manimize/ir";
import type { ViewTransform } from "../chat/viewTransform";
import { DEFAULT_ASPECT, DEFAULT_FORMAT, DEFAULT_FPS, DEFAULT_PRESET } from "./config";
import { ExportFields } from "./ExportFields";
import { ExportResultActions } from "./ExportResultActions";
import { ShareLinkSection } from "./ShareLinkSection";
import { trimError, type ExportChoices } from "./settings";
import { useExportJob } from "./useExportJob";

/**
 * Export + share panel. Desktop: card under the stage controls. Phone:
 * bottom sheet above the bottom nav (chat.css). The share link and the
 * exported file carry the scene/media only — never keys or chat text.
 */

export interface ExportPanelProps {
  readonly scene: Scene;
  readonly params: Readonly<Record<string, number>>;
  readonly view: ViewTransform;
  readonly pngAtSeconds: number;
  onClose(): void;
}

function defaultChoices(durationSeconds: number): ExportChoices {
  return {
    format: DEFAULT_FORMAT,
    preset: DEFAULT_PRESET,
    aspect: DEFAULT_ASPECT,
    fps: DEFAULT_FPS,
    trimStartSeconds: 0,
    trimEndSeconds: durationSeconds,
    transparentBackground: false,
    doubleScale: false,
  };
}

export function ExportPanel(props: ExportPanelProps) {
  const duration = effectiveDurationSeconds(props.scene);
  const [choices, setChoices] = useState<ExportChoices>(() => defaultChoices(duration));
  const job = useExportJob(true);
  const panelRef = useRef<HTMLElement>(null);

  // Desktop card opens below the stage; bring it into view. The phone
  // bottom sheet is fixed-position and needs no scrolling.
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
              : `${progress.phase} ${progress.framesDone}/${progress.framesTotal} frames`}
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
            Export
          </button>
        )}
        {running && (
          <button type="button" data-testid="export-cancel" onClick={job.cancel}>
            Cancel export
          </button>
        )}
        {job.state.phase === "done" && (
          <ExportResultActions result={job.state.result} downloadUrl={job.state.downloadUrl} />
        )}
      </div>
      <ShareLinkSection scene={props.scene} />
    </section>
  );
}
