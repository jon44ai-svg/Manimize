/**
 * M3 export e2e: MP4/GIF/PNG downloads probed in Node via
 * e2e/media-probe.ts. Determinism/golden/mobile live in
 * export-golden.spec.ts (150-line file cap).
 */
import { expect, test } from "@playwright/test";
import {
  configureExport,
  EXPORT_TIMEOUT_MS,
  generatePendulum,
  openExportPanel,
  runExport,
  SMALL_GIF,
  TRIM_SECONDS,
  useMock,
} from "./export-helpers";
import { probeGif, probeMp4, probePng } from "./media-probe";

const mock = useMock(8999);

test("mp4 export: ftyp, duration, dims and samples match settings", async ({ page }, info) => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await configureExport(page, { format: "mp4", preset: "720p", aspect: "16:9", fps: "30" });
  // Skip (not fail) where H.264 WebCodecs is unavailable: UI disables
  // the option, or the browser probe says unsupported. Verified
  // supported in this VM's headless Chrome 160 on 127.0.0.1.
  await page.getByTestId("export-format").click();
  const mp4Option = page.getByRole("option", { name: /MP4/ });
  const mp4Disabled = await mp4Option.isDisabled().catch(() => false);
  if (mp4Disabled) {
    await page.keyboard.press("Escape");
  } else {
    await mp4Option.click();
  }
  const codecSupported = await page.evaluate(async () => {
    if (typeof VideoEncoder === "undefined") return false;
    const support = await VideoEncoder.isConfigSupported({
      codec: "avc1.42001f",
      width: 1280,
      height: 720,
      bitrate: 2_000_000,
      framerate: 30,
    });
    return support.supported === true;
  });
  if (mp4Disabled || !codecSupported) {
    info.annotations.push({ type: "skip-reason", description: "H.264 WebCodecs unavailable" });
    test.skip(true, "H.264 WebCodecs unavailable in this browser");
  }
  const probe = probeMp4(await runExport(page, "pendulum.mp4"));
  expect(["isom", "iso2", "avc1", "mp41", "mp42"]).toContain(probe.majorBrand);
  expect(Math.abs(probe.durationSeconds - TRIM_SECONDS)).toBeLessThanOrEqual(0.2);
  expect(probe.widthPx).toBe(1280);
  expect(probe.heightPx).toBe(720);
  expect(probe.sampleCount).toBeGreaterThan(0);
  expect(Math.abs(probe.sampleDurationSeconds - TRIM_SECONDS)).toBeLessThanOrEqual(0.2);
});

test("gif export: GIF89a, dims, frame count and duration", async ({ page }) => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await configureExport(page, SMALL_GIF);
  const probe = probeGif(await runExport(page, "pendulum.gif"));
  expect(probe.header).toBe("GIF89a");
  // Encoder caps GIF at 960x540 pixels (EXPORT_LIMITS); 720p downscales.
  expect(probe.widthPx).toBe(960);
  expect(probe.heightPx).toBe(540);
  expect(probe.frameCount).toBeGreaterThanOrEqual(10);
  expect(Math.abs(probe.totalDelaySeconds - TRIM_SECONDS)).toBeLessThanOrEqual(0.35);
});

test("png still: signature, IHDR dims, 2x toggle when exposed", async ({ page }) => {
  test.setTimeout(EXPORT_TIMEOUT_MS);
  await generatePendulum(page, mock.port());
  await openExportPanel(page);
  await configureExport(page, { format: "png", preset: "720p", aspect: "16:9", fps: "30" });
  const scaleToggle = page.getByLabel(/2x|retina|double/i).first();
  const hasScaleToggle = await scaleToggle.isVisible().catch(() => false);
  if (hasScaleToggle && (await scaleToggle.getAttribute("aria-checked")) !== "true") {
    await scaleToggle.click();
  }
  const probe = probePng(await runExport(page, "pendulum.png"));
  const scale = hasScaleToggle ? 2 : 1;
  expect(probe.widthPx).toBe(1280 * scale);
  expect(probe.heightPx).toBe(720 * scale);
  expect(probe.chunkTypes).toContain("IDAT");
});
