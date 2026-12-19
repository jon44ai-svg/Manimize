import type { SceneIR } from "@manimize/ir/frame";

/**
 * UI-side copy of the frozen M3 encoder contract (Stream E implements
 * `apps/web/src/export/index.ts`). Structurally identical on purpose:
 * the adapter in runExport.ts is the only file importing the encoder,
 * so this UI typechecks and renders before/without that module, and the
 * coordinator verifies the two shapes still agree at integration.
 */

export type ExportFormat = "mp4" | "webm" | "gif" | "png";

export interface ExportSettings {
  readonly format: ExportFormat;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly trimStartSeconds: number;
  readonly trimEndSeconds: number;
  readonly transparentBackground: boolean;
  /** Supersampling factor (1 or 2); PNG stills expose it as "2x". */
  readonly scale: number;
}

export interface ExportFrameSource {
  readonly title: string;
  readonly durationSeconds: number;
  readonly sceneHash: string;
  readonly seed: number;
  frameAt(timeSeconds: number): SceneIR;
}

export interface ExportManifest {
  readonly sceneHash: string;
  readonly rendererVersion: string;
  readonly seed: number;
  readonly fonts: readonly string[];
  readonly format: ExportFormat;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly trimStartSeconds: number;
  readonly trimEndSeconds: number;
  readonly frameCount: number;
  readonly exportedAtIso: string;
}

export interface ExportProgress {
  readonly phase: string;
  readonly framesDone: number;
  readonly framesTotal: number;
}

export interface ExportResult {
  readonly blob: Blob;
  readonly filename: string;
  readonly manifest: ExportManifest;
  readonly manifestBlob: Blob;
}

export interface ExportRunOptions {
  readonly signal: AbortSignal;
  onProgress(progress: ExportProgress): void;
}

export interface ExportSupport {
  readonly webCodecs: boolean;
  readonly mp4: boolean;
  readonly webm: boolean;
  readonly gif: boolean;
  readonly png: boolean;
  readonly mediaRecorderFallback: boolean;
}

/** Shape runExport.ts expects from `../export/index`. */
export interface EncoderModule {
  exportScene(
    source: ExportFrameSource,
    settings: ExportSettings,
    options: ExportRunOptions,
  ): Promise<ExportResult>;
  exportPngStill(
    source: ExportFrameSource,
    settings: ExportSettings,
    atSeconds: number,
    options: ExportRunOptions,
  ): Promise<ExportResult>;
  probeExportSupport(): Promise<ExportSupport>;
}
