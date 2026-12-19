import { EXPORT_FPS_OPTIONS, GIF_MAX_FPS, TRIM_STEP_SECONDS } from "./config";
import { ExportField } from "./ExportField";
import type { ExportFieldsProps } from "./ExportFields";
import type { ExportChoices } from "./settings";

/** Timing fields (video/GIF) and still fields (PNG) for the panel. */

export function TimingFields(props: ExportFieldsProps) {
  const { choices, onChange } = props;
  const trimInput = (
    testId: string,
    value: number,
    patch: (next: number) => Partial<ExportChoices>,
  ) => (
    <input
      type="number"
      data-testid={testId}
      min={0}
      max={props.durationSeconds}
      step={TRIM_STEP_SECONDS}
      value={value}
      disabled={props.disabled}
      onChange={(event) => onChange(patch(Number(event.target.value)))}
    />
  );
  return (
    <>
      <ExportField label="Frame rate">
        <select
          data-testid="export-fps"
          value={choices.fps}
          disabled={props.disabled}
          onChange={(event) => onChange({ fps: Number(event.target.value) })}
        >
          {EXPORT_FPS_OPTIONS.map((fps) => (
            <option key={fps} value={fps}>
              {fps} fps
            </option>
          ))}
        </select>
      </ExportField>
      {choices.format === "gif" && choices.fps > GIF_MAX_FPS && (
        <p className="export-note">GIF is capped at {GIF_MAX_FPS} fps.</p>
      )}
      <ExportField label="Trim start (s)">
        {trimInput("export-trim-start", choices.trimStartSeconds, (next) => ({
          trimStartSeconds: next,
        }))}
      </ExportField>
      <ExportField label="Trim end (s)">
        {trimInput("export-trim-end", choices.trimEndSeconds, (next) => ({
          trimEndSeconds: next,
        }))}
      </ExportField>
    </>
  );
}

export function PngFields(props: ExportFieldsProps) {
  const { choices, onChange } = props;
  return (
    <>
      <p className="export-note">Still frame at {props.pngAtSeconds.toFixed(1)}s (stage time).</p>
      <label className="export-toggle">
        <input
          type="checkbox"
          data-testid="export-transparent"
          checked={choices.transparentBackground}
          disabled={props.disabled}
          onChange={(event) => onChange({ transparentBackground: event.target.checked })}
        />
        <span>Transparent background</span>
      </label>
      <label className="export-toggle">
        <input
          type="checkbox"
          data-testid="export-scale-2x"
          checked={choices.doubleScale}
          disabled={props.disabled}
          onChange={(event) => onChange({ doubleScale: event.target.checked })}
        />
        <span>2x resolution</span>
      </label>
    </>
  );
}
