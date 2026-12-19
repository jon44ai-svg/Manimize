/**
 * Minimal MP4 box parser for export e2e (M3), no external deps.
 * Asserts container structure: ftyp brand, mvhd duration, tkhd dims,
 * stsz sample count, stts sample duration. Malformed input throws
 * with the failing offset. Split from media-probe.ts (150-line cap).
 */

export interface Mp4Probe {
  readonly majorBrand: string;
  readonly durationSeconds: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly sampleCount: number;
  readonly sampleDurationSeconds: number;
}

interface Mp4Box {
  readonly type: string;
  readonly start: number;
  readonly end: number;
}

function readBoxes(bytes: Buffer, start: number, end: number): Mp4Box[] {
  const boxes: Mp4Box[] = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    const headerBytes = size === 1 ? 16 : 8;
    if (size === 1) size = Number(bytes.readBigUInt64BE(offset + 8));
    if (size === 0) size = end - offset;
    if (size < headerBytes || offset + size > end) {
      throw new Error(`mp4: bad box ${type} size ${size} at ${offset}`);
    }
    boxes.push({ type, start: offset + headerBytes, end: offset + size });
    offset += size;
  }
  return boxes;
}

function findBox(bytes: Buffer, path: readonly string[]): Mp4Box {
  let scope: Mp4Box = { type: "file", start: 0, end: bytes.length };
  for (const type of path) {
    const next = readBoxes(bytes, scope.start, scope.end).find((box) => box.type === type);
    if (next === undefined) throw new Error(`mp4: missing box ${path.join("/")}`);
    scope = next;
  }
  return scope;
}

/** mvhd/tkhd share the versioned timescale+duration layout. */
function readTimescaleDuration(
  bytes: Buffer,
  box: Mp4Box,
): { timescale: number; duration: number } {
  const version = bytes.readUInt8(box.start);
  if (version === 1) {
    return {
      timescale: bytes.readUInt32BE(box.start + 20),
      duration: Number(bytes.readBigUInt64BE(box.start + 24)),
    };
  }
  return {
    timescale: bytes.readUInt32BE(box.start + 12),
    duration: bytes.readUInt32BE(box.start + 16),
  };
}

export function probeMp4(bytes: Buffer): Mp4Probe {
  const ftyp = findBox(bytes, ["ftyp"]);
  const majorBrand = bytes.toString("ascii", ftyp.start, ftyp.start + 4);
  const movie = readTimescaleDuration(bytes, findBox(bytes, ["moov", "mvhd"]));
  const media = readTimescaleDuration(bytes, findBox(bytes, ["moov", "trak", "mdia", "mdhd"]));
  const tkhd = findBox(bytes, ["moov", "trak", "tkhd"]);
  const stbl = ["moov", "trak", "mdia", "minf", "stbl"] as const;
  const stsz = findBox(bytes, [...stbl, "stsz"]);
  const stts = findBox(bytes, [...stbl, "stts"]);
  let sampleTicks = 0;
  const entryCount = bytes.readUInt32BE(stts.start + 4);
  for (let entry = 0; entry < entryCount; entry++) {
    const at = stts.start + 8 + entry * 8;
    sampleTicks += bytes.readUInt32BE(at) * bytes.readUInt32BE(at + 4);
  }
  return {
    majorBrand,
    durationSeconds: movie.duration / movie.timescale,
    // tkhd ends with width/height as 16.16 fixed point.
    widthPx: bytes.readUInt32BE(tkhd.end - 8) / 65536,
    heightPx: bytes.readUInt32BE(tkhd.end - 4) / 65536,
    sampleCount: bytes.readUInt32BE(stsz.start + 8),
    sampleDurationSeconds: sampleTicks / media.timescale,
  };
}
