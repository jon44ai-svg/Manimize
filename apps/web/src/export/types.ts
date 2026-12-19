import type { SceneIR } from "@manimize/ir/frame";

/**
 * Frozen M3 export contract (Stream E). UI/share streams code against
 * these shapes; change them only with a flag to the coordinator.
 * See docs/EXPORT.md for semantics, caps and the fallback matrix.
 */
export type ExportFormat = "mp4" | "webm" | "gif" | "png";

export interface ExportSettings {
  readonly format: ExportFormat;
  /** Final frame width in px (video/GIF; PNG stills multiply by scale). */
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly trimStartSeconds: number;
  readonly trimEndSeconds: number;
  /** Honored by PNG/GIF; MP4/WebM always render an opaque background. */
  readonly transparentBackground: boolean;
  /** PNG still only: 1 or 2. Ignored by video/GIF. */
  readonly scale: number;
}

/**
 * A deterministic scene sampler. `frameAt(t)` must be a pure function of
 * t (same t, same SceneIR) — that purity is what makes exports
 * reproducible. `sceneHash`/`seed` identify the authoring scene.
 */
export interface ExportFrameSource {
  readonly title: string;
  readonly durationSeconds: number;
  readonly sceneHash: string;
  readonly seed: number;
  frameAt(tSeconds: number): SceneIR;
}

/**
 * Reproducibility sidecar, always returned as JSON (`manifestBlob`) and
 * embedded in MP4/WebM metadata. Built only from source/settings fields —
 * never from credentials or storage. `exportedAtIso` is the one
 * non-deterministic field; frames never depend on it.
 */
export interface ExportManifest {
  readonly app: "manimize";
  readonly manifestVersion: 1;
  readonly title: string;
  readonly sceneHash: string;
  readonly rendererVersion: string;
  readonly seed: number;
  readonly fonts: readonly string[];
  readonly format: ExportFormat;
  /** Effective pixels actually encoded (after GIF caps / PNG scale). */
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly trimStartSeconds: number;
  readonly trimEndSeconds: number;
  readonly frameCount: number;
  readonly exportedAtIso: string;
}

export interface ExportProgress {
  readonly phase: "rendering" | "encoding" | "muxing" | "done";
  readonly framesDone: number;
  readonly framesTotal: number;
}

export interface ExportResult {
  readonly blob: Blob;
  readonly filename: string;
  readonly manifest: ExportManifest;
  readonly manifestBlob: Blob;
}

export interface ExportOptions {
  readonly signal: AbortSignal;
  onProgress(progress: ExportProgress): void;
}

export interface ExportSupport {
  readonly webCodecs: boolean;
  readonly mp4: boolean;
  readonly webm: boolean;
  readonly gif: true;
  readonly png: true;
  /** MediaRecorder exists. Reported for UI copy only: the deterministic
   *  exporter never uses it (realtime capture is not frame-stepped). */
  readonly mediaRecorderFallback: boolean;
}

export type ExportErrorCode = "unsupported" | "cancelled" | "too-large" | "encode-failed";

export class ExportError extends Error {
  readonly code: ExportErrorCode;

  constructor(code: ExportErrorCode, message: string) {
    super(message);
    this.name = "ExportError";
    this.code = code;
  }
}
