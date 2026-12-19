/**
 * Minimal declarations for gifenc 1.0.3, which ships no TypeScript types.
 * Only the surface gif-encode.ts uses; signatures follow the package
 * README and src/index.js / src/pnnquant2.js / src/palettize.js.
 */
declare module "gifenc" {
  /** Palette entries are [r, g, b] or [r, g, b, a] bytes. */
  export type GifPalette = readonly (readonly number[])[];

  export type GifQuantizeFormat = "rgb565" | "rgb444" | "rgba4444";

  export interface GifQuantizeOptions {
    readonly format?: GifQuantizeFormat;
    readonly oneBitAlpha?: boolean;
    readonly clearAlpha?: boolean;
    readonly clearAlphaColor?: number;
    readonly clearAlphaThreshold?: number;
  }

  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: GifQuantizeOptions,
  ): number[][];

  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: GifPalette,
    format?: GifQuantizeFormat,
  ): Uint8Array;

  export interface GifWriteFrameOptions {
    readonly palette?: GifPalette;
    readonly delay?: number;
    readonly repeat?: number;
    readonly transparent?: boolean;
    readonly transparentIndex?: number;
    readonly dispose?: number;
  }

  export interface GifEncoderInstance {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: GifWriteFrameOptions,
    ): void;
    finish(): void;
    bytes(): Uint8Array;
  }

  export function GIFEncoder(options?: {
    readonly initialCapacity?: number;
    readonly auto?: boolean;
  }): GifEncoderInstance;
}
