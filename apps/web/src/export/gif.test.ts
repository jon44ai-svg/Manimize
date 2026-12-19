import { describe, expect, it } from "vitest";
import { GifFrameEncoder } from "./gif-encode";

function solidFrame(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number],
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
  return data;
}

interface ParsedGif {
  readonly width: number;
  readonly height: number;
  readonly frameCount: number;
  readonly delaysCentiseconds: readonly number[];
  readonly transparentFlags: readonly boolean[];
}

/** Minimal GIF89a block walker: header, LSD/GCT, extensions, images. */
function parseGif(bytes: Uint8Array): ParsedGif {
  expect(String.fromCharCode(...bytes.slice(0, 6))).toBe("GIF89a");
  const width = (bytes[6] ?? 0) | ((bytes[7] ?? 0) << 8);
  const height = (bytes[8] ?? 0) | ((bytes[9] ?? 0) << 8);
  const packed = bytes[10] ?? 0;
  let offset = 13 + (packed & 0x80 ? 3 * 2 ** ((packed & 0x07) + 1) : 0);
  let frameCount = 0;
  const delays: number[] = [];
  const transparentFlags: boolean[] = [];
  const skipSubBlocks = (): void => {
    for (;;) {
      const size = bytes[offset] ?? 0;
      offset += 1 + size;
      if (size === 0) return;
    }
  };
  for (;;) {
    const marker = bytes[offset] ?? 0;
    offset += 1;
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      const label = bytes[offset] ?? 0;
      offset += 1;
      if (label === 0xf9) {
        const blockSize = bytes[offset] ?? 0;
        transparentFlags.push(((bytes[offset + 1] ?? 0) & 1) === 1);
        delays.push((bytes[offset + 2] ?? 0) | ((bytes[offset + 3] ?? 0) << 8));
        offset += 1 + blockSize;
        skipSubBlocks();
      } else {
        skipSubBlocks();
      }
    } else if (marker === 0x2c) {
      frameCount += 1;
      const imagePacked = bytes[offset + 8] ?? 0;
      offset += 9 + (imagePacked & 0x80 ? 3 * 2 ** ((imagePacked & 0x07) + 1) : 0);
      offset += 1; // LZW minimum code size
      skipSubBlocks();
    } else {
      throw new Error(`unexpected GIF block marker 0x${marker.toString(16)} at ${offset - 1}`);
    }
  }
  return { width, height, frameCount, delaysCentiseconds: delays, transparentFlags };
}

describe("GifFrameEncoder", () => {
  it("encodes synthetic frames with correct header, dims, count, delay", () => {
    const encoder = new GifFrameEncoder(8, 6, false, 20);
    encoder.addFrame(solidFrame(8, 6, [255, 0, 0, 255]));
    encoder.addFrame(solidFrame(8, 6, [0, 255, 0, 255]));
    encoder.addFrame(solidFrame(8, 6, [0, 0, 255, 255]));
    const parsed = parseGif(encoder.finish());
    expect(parsed).toMatchObject({ width: 8, height: 6, frameCount: 3 });
    expect(parsed.delaysCentiseconds).toEqual([5, 5, 5]); // 20fps → 50ms
    expect(parsed.transparentFlags).toEqual([false, false, false]);
  });

  it("is byte-deterministic for identical frames", () => {
    const encode = (): Uint8Array => {
      const encoder = new GifFrameEncoder(16, 16, false, 10);
      const frame = solidFrame(16, 16, [20, 40, 60, 255]);
      frame.set([200, 100, 50, 255], 0);
      encoder.addFrame(frame);
      encoder.addFrame(solidFrame(16, 16, [90, 90, 90, 255]));
      return encoder.finish();
    };
    expect(encode()).toEqual(encode());
  });

  it("marks transparent frames with 1-bit transparency", () => {
    const encoder = new GifFrameEncoder(4, 4, true, 10);
    const frame = solidFrame(4, 4, [255, 255, 255, 255]);
    frame.set([0, 0, 0, 0], 0);
    frame.set([0, 0, 0, 0], 4);
    encoder.addFrame(frame);
    encoder.addFrame(solidFrame(4, 4, [0, 0, 0, 0]));
    const parsed = parseGif(encoder.finish());
    expect(parsed.frameCount).toBe(2);
    expect(parsed.transparentFlags).toEqual([true, true]);
  });

  it("rejects wrong-sized frames and empty exports", () => {
    const encoder = new GifFrameEncoder(4, 4, false, 10);
    expect(() => encoder.addFrame(new Uint8ClampedArray(8))).toThrowError(
      expect.objectContaining({ code: "encode-failed" }),
    );
    expect(() => encoder.finish()).toThrowError(expect.objectContaining({ code: "encode-failed" }));
  });
});
