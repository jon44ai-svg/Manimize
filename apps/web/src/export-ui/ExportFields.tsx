import {
  BASE_FORMATS,
  EXPORT_ASPECTS,
  EXPORT_PRESETS,
  FORMAT_LABELS,
  GIF_MAX_PIXELS,
  type ExportAspect,
  type ExportPreset,
} from "./config";
import { Picker, Toggle } from "../ui/controls";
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
        <Picker
          testId="export-format"
          ariaLabel="Export format"
          value={choices.format}
          disabled={props.disabled}
          options={formats.map((format) => ({
            value: format,
            label:
              FORMAT_LABELS[format] +
              (formatDisabled(format, support) ? " (unsupported here)" : ""),
            disabled: formatDisabled(format, support),
          }))}
          onChange={(value) => {
            if (isFormat(value)) onChange({ format: value });
          }}
        />
      </ExportField>
      <ExportField label="Preset">
        <Picker
          testId="export-preset"
          ariaLabel="Export preset"
          value={choices.preset}
          disabled={props.disabled}
          options={EXPORT_PRESETS.map((preset) => ({ value: preset.id, label: preset.label }))}
          onChange={(value) => {
            if (isPreset(value)) onChange({ preset: value });
          }}
        />
      </ExportField>
      <ExportField label="Aspect">
        <Picker
          testId="export-aspect"
          ariaLabel="Export aspect"
          value={choices.aspect}
          disabled={props.disabled}
          options={EXPORT_ASPECTS.map((aspect) => ({ value: aspect.id, label: aspect.label }))}
          onChange={(value) => {
            if (isAspect(value)) onChange({ aspect: value });
          }}
        />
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
    <div className="export-toggle">
      <Toggle
        testId="export-narration"
        ariaLabel="Include narration script (.txt + .srt)"
        checked={props.includeNarration && props.narrationAvailable}
        disabled={props.disabled || !props.narrationAvailable}
        onChange={props.onChange}
      />
      <span>
        Include narration script (.txt + .srt)
        {!props.narrationAvailable && (
          <span className="export-note"> — unavailable for this scene</span>
        )}
      </span>
    </div>
  );
}
