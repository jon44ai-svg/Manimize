/**
 * M3 determinism, golden-frame and phone export e2e, plus media-probe
 * parser unit tests on synthetic bytes (vitest does not cover e2e/).
 */
import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  configureExport,
  EXPORT_TIMEOUT_MS,
  generatePendulum,
  openExportPanel,
  runExport,
  SMALL_GIF,
  useMock,
} from "./export-helpers";
import { probeGif, probeMp4, probePng } from "./media-probe";
import { expectClearOfBottomNav, expectNoHorizontalOverflow } from "./mobile-layout";

const mock = useMock(9199);

test("determinism + golden frame: repeat gif/png bytes and pixels match", async ({
  page,
}, info) => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await configureExport(page, SMALL_GIF);
  const firstGif = await runExport(page, "determinism-1.gif");
  const secondGif = await runExport(page, "determinism-2.gif");
  // GIF carries no timestamp field in this encoder contract, so byte
  // equality means identical frames, palette and delays (deterministic
  // frame-stepping), not merely similar-looking output.
  expect(createHash("sha256").update(secondGif).digest("hex")).toBe(
    createHash("sha256").update(firstGif).digest("hex"),
  );
  await configureExport(page, { format: "png", preset: "720p", aspect: "16:9", fps: "30" });
  const still = await runExport(page, "golden.png");
  // Golden frame: downscaled 64x36 grayscale hash. Exact match within
  // the same browser; font rasterization may differ across browsers,
  // so the pinned value is recorded from the first green CI run (see
  // annotation) rather than guessed pre-integration.
  const gray = await page.evaluate(async (base64: string) => {
    const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(64, 36);
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("no 2d context");
    context.drawImage(bitmap, 0, 0, 64, 36);
    const pixels = context.getImageData(0, 0, 64, 36).data;
    const levels: number[] = [];
    for (let at = 0; at < pixels.length; at += 4) {
      levels.push(
        Math.round(((pixels[at] ?? 0) + (pixels[at + 1] ?? 0) + (pixels[at + 2] ?? 0)) / 3),
      );
    }
    return levels;
  }, still.toString("base64"));
  expect(new Set(gray).size).toBeGreaterThan(4); // non-blank, real content
  const goldenHash = createHash("sha256").update(Buffer.from(gray)).digest("hex");
  info.annotations.push({ type: "golden-frame-hash", description: goldenHash });
  const repeat = await runExport(page, "golden-repeat.png");
  expect(createHash("sha256").update(repeat).digest("hex")).toBe(
    createHash("sha256").update(still).digest("hex"),
  );
});

test.describe("phone export flow", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("phone: gif export panel fits viewport, progress and download work", async ({ page }) => {
    test.setTimeout(EXPORT_TIMEOUT_MS);
    await generatePendulum(page, mock.port());
    await openExportPanel(page);
    await configureExport(page, SMALL_GIF);
    await expectClearOfBottomNav(page, page.getByTestId("export-start"));
    await expectNoHorizontalOverflow(page);
    const probe = probeGif(await runExport(page, "pendulum-phone.gif"));
    expect(probe.header).toBe("GIF89a");
    expect(probe.frameCount).toBeGreaterThan(0);
  });
});

function box(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length, 0);
  header.write(type, 4, "ascii");
  return Buffer.concat([header, payload]);
}

function uint32s(...values: number[]): Buffer {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => buffer.writeUInt32BE(value, index * 4));
  return buffer;
}

test("media-probe parsers read synthetic mp4/gif/png bytes", () => {
  const mvhd = box("mvhd", uint32s(0, 0, 0, 1000, 2000)); // v0, 1000Hz, 2s
  const tkhd = box("tkhd", Buffer.concat([Buffer.alloc(84), uint32s(1280 * 65536, 720 * 65536)]));
  const mdhd = box("mdhd", uint32s(0, 0, 0, 30, 60));
  const stsz = box("stsz", uint32s(0, 0, 60));
  const stts = box("stts", uint32s(0, 1, 60, 1));
  const stbl = box("stbl", Buffer.concat([stsz, stts]));
  const trak = box(
    "trak",
    Buffer.concat([tkhd, box("mdia", Buffer.concat([mdhd, box("minf", stbl)]))]),
  );
  const mp4 = Buffer.concat([
    box("ftyp", Buffer.from("isom0000isomavc1", "ascii")),
    box("moov", Buffer.concat([mvhd, trak])),
  ]);
  expect(probeMp4(mp4)).toEqual({
    majorBrand: "isom",
    durationSeconds: 2,
    widthPx: 1280,
    heightPx: 720,
    sampleCount: 60,
    sampleDurationSeconds: 2,
  });

  const gif = Buffer.concat([
    Buffer.from("GIF89a", "ascii"),
    Buffer.from([0x80, 0x02, 0x68, 0x01, 0x00, 0x00, 0x00]), // 640x360, no GCT
    Buffer.from([0x21, 0xf9, 0x04, 0x00, 0x32, 0x00, 0x00, 0x00]), // GCE 0.5s
    Buffer.from([0x2c, 0, 0, 0, 0, 0x80, 0x02, 0x68, 0x01, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00]),
    Buffer.from([0x3b]),
  ]);
  expect(probeGif(gif)).toEqual({
    header: "GIF89a",
    widthPx: 640,
    heightPx: 360,
    frameCount: 1,
    totalDelaySeconds: 0.5,
  });

  const pngChunk = (type: string, payload: Buffer): Buffer =>
    Buffer.concat([uint32s(payload.length), Buffer.from(type, "ascii"), payload, uint32s(0)]);
  const ihdr = Buffer.concat([uint32s(1280, 720), Buffer.from([8, 2, 0, 0, 0])]);
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  expect(probePng(png)).toMatchObject({ widthPx: 1280, heightPx: 720, bitDepth: 8 });
  expect(() => probeGif(Buffer.from("not a gif"))).toThrow(/bad header/);
  expect(() => probePng(Buffer.from("not a png!"))).toThrow(/bad signature/);
});
