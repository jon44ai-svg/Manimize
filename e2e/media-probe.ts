/**
 * Pure-Node media byte probes for export e2e (M3): minimal MP4 box,
 * GIF block and PNG chunk parsers, no external deps. They assert on
 * container structure (duration, dims, sample/frame counts), not on
 * decoded pixels. Malformed input throws with the failing offset so a
 * broken encoder fails loudly instead of probing as zeros.
 */

export { probeMp4, type Mp4Probe } from "./media-probe-mp4";

export interface GifProbe {
  readonly header: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly frameCount: number;
  readonly totalDelaySeconds: number;
}

export interface PngProbe {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly bitDepth: number;
  readonly colorType: number;
  readonly chunkTypes: readonly string[];
}

function skipSubBlocks(bytes: Buffer, offset: number): number {
  let at = offset;
  for (;;) {
    const size = bytes.readUInt8(at);
    at += 1;
    if (size === 0) return at;
    at += size;
    if (at > bytes.length) throw new Error("gif: sub-block overruns file");
  }
}

export function probeGif(bytes: Buffer): GifProbe {
  const header = bytes.toString("ascii", 0, 6);
  if (header !== "GIF89a" && header !== "GIF87a") throw new Error(`gif: bad header ${header}`);
  const widthPx = bytes.readUInt16LE(6);
  const heightPx = bytes.readUInt16LE(8);
  const packed = bytes.readUInt8(10);
  let offset = 13 + (packed & 0x80 ? 3 * 2 ** ((packed & 0x07) + 1) : 0);
  let frameCount = 0;
  let delayCentiseconds = 0;
  while (offset < bytes.length) {
    const marker = bytes.readUInt8(offset);
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      const label = bytes.readUInt8(offset + 1);
      if (label === 0xf9) delayCentiseconds += bytes.readUInt16LE(offset + 4);
      offset = skipSubBlocks(bytes, offset + 2);
    } else if (marker === 0x2c) {
      frameCount += 1;
      const imagePacked = bytes.readUInt8(offset + 9);
      offset += 10 + (imagePacked & 0x80 ? 3 * 2 ** ((imagePacked & 0x07) + 1) : 0);
      offset = skipSubBlocks(bytes, offset + 1); // +1: LZW minimum code size
    } else {
      throw new Error(`gif: unknown block 0x${marker.toString(16)} at ${offset}`);
    }
  }
  return { header, widthPx, heightPx, frameCount, totalDelaySeconds: delayCentiseconds / 100 };
}

export function probePng(bytes: Buffer): PngProbe {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!signature.every((byte, index) => bytes.readUInt8(index) === byte)) {
    throw new Error("png: bad signature");
  }
  const chunkTypes: string[] = [];
  let offset = 8;
  let ihdr: PngProbe | undefined;
  while (offset + 8 <= bytes.length) {
    const size = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    chunkTypes.push(type);
    if (type === "IHDR") {
      ihdr = {
        widthPx: bytes.readUInt32BE(offset + 8),
        heightPx: bytes.readUInt32BE(offset + 12),
        bitDepth: bytes.readUInt8(offset + 16),
        colorType: bytes.readUInt8(offset + 17),
        chunkTypes,
      };
    }
    offset += 12 + size;
    if (type === "IEND") break;
  }
  if (ihdr === undefined) throw new Error("png: missing IHDR");
  return ihdr;
}
