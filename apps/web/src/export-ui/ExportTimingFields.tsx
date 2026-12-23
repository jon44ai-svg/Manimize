import { Picker, Toggle } from "../ui/controls";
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
        <Picker
          testId="export-fps"
          ariaLabel="Export frame rate"
          value={String(choices.fps)}
          disabled={props.disabled}
          options={EXPORT_FPS_OPTIONS.map((fps) => ({
            value: String(fps),
            label: `${fps} fps`,
          }))}
          onChange={(value) => onChange({ fps: Number(value) })}
        />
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
      <div className="export-toggle">
        <Toggle
          testId="export-transparent"
          ariaLabel="Transparent background"
          checked={choices.transparentBackground}
          disabled={props.disabled}
          onChange={(checked) => onChange({ transparentBackground: checked })}
        />
        <span>Transparent background</span>
      </div>
      <div className="export-toggle">
        <Toggle
          testId="export-scale-2x"
          ariaLabel="2x resolution"
          checked={choices.doubleScale}
          disabled={props.disabled}
          onChange={(checked) => onChange({ doubleScale: checked })}
        />
        <span>2x resolution</span>
      </div>
    </>
  );
}
