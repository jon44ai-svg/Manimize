import { GIFEncoder, applyPalette, quantize, type GifEncoderInstance } from "gifenc";
import { EXPORT_CONFIG } from "./config";
import { ExportError } from "./types";

/**
 * Pure GIF frame encoder (gifenc): RGBA in, GIF bytes out. Runs inside
 * gif-worker.ts in the browser and directly in unit tests. No DOM, no
 * clock, no randomness — same frames in, identical bytes out.
 *
 * Transparency is 1-bit (GIF's model): alpha below the config threshold
 * becomes the reserved palette index 0; everything else is opaque.
 * gifenc has no dithering, which suits flat vector-style scenes.
 */
export class GifFrameEncoder {
  readonly #width: number;
  readonly #height: number;
  readonly #transparent: boolean;
  readonly #delayMs: number;
  readonly #gif: GifEncoderInstance;
  #framesWritten = 0;

  constructor(width: number, height: number, transparent: boolean, fps: number) {
    this.#width = width;
    this.#height = height;
    this.#transparent = transparent;
    this.#delayMs = Math.round(1000 / fps);
    this.#gif = GIFEncoder();
  }

  get framesWritten(): number {
    return this.#framesWritten;
  }

  addFrame(rgba: Uint8ClampedArray): void {
    const expectedBytes = this.#width * this.#height * 4;
    if (rgba.length !== expectedBytes) {
      throw new ExportError(
        "encode-failed",
        `GIF frame has ${rgba.length} bytes, expected ${expectedBytes} (${this.#width}×${this.#height} RGBA).`,
      );
    }
    // gifenc reinterprets rgba.buffer as Uint32Array: needs offset 0.
    const aligned = rgba.byteOffset === 0 ? rgba : new Uint8ClampedArray(rgba);
    if (this.#transparent) this.#addTransparentFrame(aligned);
    else this.#addOpaqueFrame(aligned);
    this.#framesWritten += 1;
  }

  finish(): Uint8Array {
    if (this.#framesWritten === 0) {
      throw new ExportError("encode-failed", "GIF export produced no frames.");
    }
    this.#gif.finish();
    return this.#gif.bytes();
  }

  #addOpaqueFrame(rgba: Uint8ClampedArray): void {
    const palette = quantize(rgba, EXPORT_CONFIG.gifPaletteColors, { format: "rgb565" });
    const index = applyPalette(rgba, palette, "rgb565");
    this.#gif.writeFrame(index, this.#width, this.#height, {
      palette,
      delay: this.#delayMs,
      repeat: 0,
    });
  }

  #addTransparentFrame(rgba: Uint8ClampedArray): void {
    const thresholded = thresholdAlpha(rgba);
    const quantized = quantize(thresholded, EXPORT_CONFIG.gifPaletteColors - 1, {
      format: "rgba4444",
      oneBitAlpha: true,
      clearAlpha: true,
    });
    // Reserve index 0 for transparency regardless of quantizer merging.
    const palette = [[0, 0, 0, 0], ...quantized.filter((color) => color[3] !== 0)];
    const index = applyPalette(thresholded, palette, "rgba4444");
    forceTransparentIndex(thresholded, index);
    this.#gif.writeFrame(index, this.#width, this.#height, {
      palette,
      delay: this.#delayMs,
      repeat: 0,
      transparent: true,
      transparentIndex: 0,
    });
  }
}

/** Snap alpha to 0/255; transparent pixels get cleared RGB. */
function thresholdAlpha(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) < EXPORT_CONFIG.gifAlphaThreshold) continue;
    out[i] = rgba[i] ?? 0;
    out[i + 1] = rgba[i + 1] ?? 0;
    out[i + 2] = rgba[i + 2] ?? 0;
    out[i + 3] = 255;
  }
  return out;
}

function forceTransparentIndex(thresholded: Uint8ClampedArray, index: Uint8Array): void {
  for (let pixel = 0; pixel < index.length; pixel += 1) {
    if (thresholded[pixel * 4 + 3] === 0) index[pixel] = 0;
  }
}
