import {
  BASE_FORMATS,
  EXPORT_ASPECTS,
  EXPORT_PRESETS,
  FORMAT_LABELS,
  GIF_MAX_PIXELS,
  type ExportAspect,
  type ExportPreset,
} from "./config";
import { dimensionsFor, effectiveFps, type ExportChoices } from "./settings";
import { ExportField } from "./ExportField";
import { PngFields, TimingFields } from "./ExportTimingFields";
import type { ExportFormat, ExportSupport } from "./types";

/** Panel form fields; every control keeps a >=44px touch target (CSS). */

export interface ExportFieldsProps {
  readonly choices: ExportChoices;
  readonly support: ExportSupport | null;
  readonly durationSeconds: number;
  readonly pngAtSeconds: number;
  readonly disabled: boolean;
  onChange(patch: Partial<ExportChoices>): void;
}

function formatDisabled(format: ExportFormat, support: ExportSupport | null): boolean {
  // No MediaRecorder fallback by design (realtime capture is not
  // deterministic; docs/EXPORT.md) — unsupported means disabled.
  return support !== null && !support[format];
}

function isFormat(value: string): value is ExportFormat {
  return value === "mp4" || value === "webm" || value === "gif" || value === "png";
}

function isPreset(value: string): value is ExportPreset {
  return value === "720p" || value === "1080p";
}

function isAspect(value: string): value is ExportAspect {
  return value === "16:9" || value === "1:1" || value === "9:16";
}

export function ExportFields(props: ExportFieldsProps) {
  const { choices, support, onChange } = props;
  const formats = support?.webm === true ? [...BASE_FORMATS, "webm" as const] : BASE_FORMATS;
  const { width, height } = dimensionsFor(choices.preset, choices.aspect);
  const isPng = choices.format === "png";
  return (
    <div className="export-fields">
      <ExportField label="Format">
        <select
          data-testid="export-format"
          value={choices.format}
          disabled={props.disabled}
          onChange={(event) => {
            if (isFormat(event.target.value)) onChange({ format: event.target.value });
          }}
        >
          {formats.map((format) => (
            <option key={format} value={format} disabled={formatDisabled(format, support)}>
              {FORMAT_LABELS[format]}
              {formatDisabled(format, support) ? " (unsupported here)" : ""}
            </option>
          ))}
        </select>
      </ExportField>
      <ExportField label="Preset">
        <select
          data-testid="export-preset"
          value={choices.preset}
          disabled={props.disabled}
          onChange={(event) => {
            if (isPreset(event.target.value)) onChange({ preset: event.target.value });
          }}
        >
          {EXPORT_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </select>
      </ExportField>
      <ExportField label="Aspect">
        <select
          data-testid="export-aspect"
          value={choices.aspect}
          disabled={props.disabled}
          onChange={(event) => {
            if (isAspect(event.target.value)) onChange({ aspect: event.target.value });
          }}
        >
          {EXPORT_ASPECTS.map((aspect) => (
            <option key={aspect.id} value={aspect.id}>
              {aspect.label}
            </option>
          ))}
        </select>
      </ExportField>
      <p className="export-dimensions" data-testid="export-dimensions">
        {width} × {height}px{isPng && choices.doubleScale ? " at 2x" : ""}
        {choices.format === "gif" && width * height > GIF_MAX_PIXELS
          ? " (GIF downscaled to fit 960×540 cap)"
          : ""}
      </p>
      {isPng ? <PngFields {...props} /> : <TimingFields {...props} />}
      {!isPng && (
        <p className="export-note">
          {effectiveFps(choices.format, choices.fps)} fps · scene is {props.durationSeconds}s
        </p>
      )}
    </div>
  );
}

export interface NarrationToggleProps {
  readonly includeNarration: boolean;
  /** False when the scene has no narration script (honest disabled). */
  readonly narrationAvailable: boolean;
  readonly disabled: boolean;
  onChange(include: boolean): void;
}

/** "Include narration script (.txt + .srt)" sidecar toggle. */
export function NarrationToggle(props: NarrationToggleProps) {
  return (
    <label className="export-toggle">
      <input
        type="checkbox"
        data-testid="export-narration"
        checked={props.includeNarration && props.narrationAvailable}
        disabled={props.disabled || !props.narrationAvailable}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      <span>
        Include narration script (.txt + .srt)
        {!props.narrationAvailable && (
          <span className="export-note"> — unavailable for this scene</span>
        )}
      </span>
    </label>
  );
}
