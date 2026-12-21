# Export (M3)

Deterministic, frame-stepped export of a scene to MP4 / WebM / GIF / PNG,
entirely in the browser. Code: `apps/web/src/export/` (Stream E). The
public contract is frozen in `export/index.ts`; this doc records the
research, choices, caps and honest limits behind it.

## Contract summary

- `exportScene(source, settings, { signal, onProgress })` — video/GIF;
  format `"png"` delegates to a still at `trimStartSeconds`.
- `exportPngStill(source, settings, atSeconds, options)` — frameCount 1;
  manifest trim collapses to the sampled instant.
- `probeExportSupport(): Promise<ExportSupport>` — async because codec
  support is an async query (`VideoEncoder.isConfigSupported`, via
  Mediabunny `canEncodeVideo` at 1280×720@30).
- `EXPORT_LIMITS` (in `export/config.ts`) — every cap below.
- `ExportError` with code `unsupported | cancelled | too-large |
  encode-failed`. UI copy should key off the code, message is human text.
- Every result carries `blob`, slug `filename`, `manifest`, and
  `manifestBlob` (sidecar JSON). MP4/WebM also embed the manifest JSON in
  container metadata (title + comment) via Mediabunny `setMetadataTags`.

## Determinism

Frame `i` is sampled at `t = trimStartSeconds + i / fps` for
`t < trimEndSeconds`, rendered offscreen at exact export pixels through
`Canvas2dRenderer` with `drawTex: true`. No wall clock or randomness in
the frame path; `manifest.exportedAtIso` is the only non-deterministic
field, and MP4/WebM `creationTime` metadata is explicitly nulled. Same
source + settings ⇒ identical frames, identical GIF/PNG bytes (unit
tested for GIF), and identical video frame sequence (encoder bitstreams
may still differ across browsers/hardware — that is codec territory, not
frame territory). The source's `frameAt(t)` must be pure; that purity is
the reproducibility foundation and is the caller's contract.

Pixel-level determinism (same canvas ops ⇒ same pixels) is asserted by
the e2e golden test in a real browser (Stream G); the node-env unit
suite covers schedule, validation, manifest purity and GIF bytes.

TeX labels are baked with Canvas2D's serif plain-text fallback
(`texToPlainText`), not KaTeX typesetting: canvas cannot rasterize KaTeX
HTML without an SVG foreignObject detour (font embedding + tainting
risks). This matches what the chat stage currently draws. If export
fidelity for TeX becomes a requirement, the seam is
`export/render-frame.ts` — rasterize labels once per distinct string and
composite. Recorded as a known fidelity limit, not a silent one.

## Library choices (researched 2026-12-19)

### MP4/WebM: Mediabunny 1.66.8 (MPL-2.0), exact pin

- Pure TypeScript, zero dependencies, tree-shakable; wraps WebCodecs
  (`VideoEncoder`) with container muxers. `CanvasSource` captures a
  canvas with explicit timestamps/durations — exactly frame-stepping.
- Successor to the same author's `mp4-muxer`/`webm-muxer`, both
  deprecated on npm with Mediabunny named as replacement, so the
  fallback `mp4-muxer` (MIT) was not needed: install + build + real
  headless-Chrome encodes succeeded (below).
- MPL-2.0 is weak copyleft: file-level, fine for closed-source use; we
  do not modify its files. Sources: https://mediabunny.dev/ ,
  https://npm.io/package/mediabunny , package `LICENSE` in the install.
- Codecs: MP4 = H.264 (`avc`), WebM = VP9 with VP8 fallback, quality
  `"high"`, keyframe interval 2 s, `latencyMode: "quality"` (no dropped
  frames). Mediabunny is dynamically imported, so it stays out of the
  initial bundle until an export/probe runs.

### GIF: gifenc 1.0.3 (MIT), exact pin

- `quantize` (PNN) + `applyPalette` + `GIFEncoder`; pure JS, worker
  friendly, ~12 kB worker chunk. No dithering — acceptable for flat
  vector-style scenes, banding on gradients is the known cost.
- Ships no TypeScript types; `export/gifenc.d.ts` declares the used
  surface. Sources: https://npm.io/package/gifenc , package README.
- Encoding runs in a Vite module worker (`gif-worker.ts`); RGBA buffers
  are transferred zero-copy with a pipeline depth of 4 frames for
  backpressure. Cancel terminates the worker. Without `Worker` support
  the same encoder runs on the main thread with per-frame yields.
- Transparency is GIF's 1-bit model: alpha < 128 becomes reserved
  palette index 0, everything else opaque. Delay is `round(1000/fps)`
  ms stored in centiseconds, so fps values that don't divide 100
  (e.g. 30) drift slightly in playback rate; 10/20/25 are exact.

## Fallback matrix

| Environment | MP4 | WebM | GIF | PNG |
| --- | --- | --- | --- | --- |
| Headless Chrome 160 (tested 2026-12-19) | ✅ H.264 | ✅ VP9/VP8 | ✅ worker | ✅ |
| Chrome/Edge desktop + Android (WebCodecs) | expected ✅ | expected ✅ | ✅ | ✅ |
| Safari (WebCodecs partial, version-dependent) | probe-gated | probe-gated | ✅ | ✅ |
| Firefox (WebCodecs encode support varies) | probe-gated | probe-gated | ✅ | ✅ |
| No WebCodecs at all | `unsupported` error | `unsupported` error | ✅ | ✅ |

Only the first row is verified; the rest is probe-driven at runtime
(`probeExportSupport`) and untested on real Safari/Firefox. When video
is unavailable the error message points at GIF/PNG, which always work.

**MediaRecorder is deliberately not a fallback.** `canvas.captureStream`
is realtime: frame timing depends on wall clock and machine load, which
breaks the reproducibility contract. `probeExportSupport` still reports
`mediaRecorderFallback` availability for UI copy, but the exporter never
uses it. Honest `unsupported` beats a non-deterministic file.

Performance note: headless software H.264 encoded 640×360@30, 1 s in
~10 s wall in the smoke run; real devices use hardware encoders. GIF
quantization is the slow path (~0.35 s/frame at 480×270 headless);
caps below keep it bounded and the worker keeps the UI responsive.

## Caps (`EXPORT_LIMITS`)

- Frame: each edge 2..3840 px, area ≤ 3840×2160. MP4 needs even
  dimensions (H.264 chroma subsampling) — odd dims are `unsupported`,
  not silently resized. WebM/GIF/PNG accept odd dims.
- fps: integer 1..60. Trim within scene duration, ≤ 120 s, ≤ 3600
  frames (`too-large` beyond).
- GIF: settings are a maximum — downscaled aspect-preserving to fit
  960×960 and 960×540 px, fps capped at 30, ≤ 900 frames. The manifest
  records the effective pixels/fps actually encoded.
- PNG: scale 1× or 2× multiplies requested pixels (area cap applies to
  the result). Transparent background honored.
- Transparency: PNG/GIF only. MP4/WebM force an opaque scene background
  (flag ignored, documented here and in the type).
- 3D scenes (`sceneNeeds3d`): the Three adapter renders offscreen and
  composites under the 2D pass (same-task `drawImage`, no
  `preserveDrawingBuffer` needed). Transparent + 3D is `unsupported`
  with a clear message — the Three canvas is opaque, and exporting a
  silently-wrong background would be worse than refusing.

## Manifest & secrets

Built only from `ExportFrameSource` + settings + plan fields
(`export/manifest.ts` is pure given the timestamp). There is no path
for API keys, provider data or storage to enter; a unit test asserts
the exact key set and rejects secret-shaped field names. Fields:
app/manifestVersion, title, sceneHash, rendererVersion
(`canvas2d-1+three-1`, bumped when frame rendering changes pixels),
seed, fonts baked into frames, format, effective width/height/fps,
trim, frameCount, exportedAtIso.

## Deferred: desktop ffmpeg sidecar

Tauri builds could shell out to a bundled ffmpeg for faster/4K/batch
export and true KaTeX rasterization. Deferred dilemma: bundling ffmpeg
adds tens of MB and GPL/LGPL build-variant licensing questions, versus
WebCodecs which is already hardware-accelerated and license-clean.
Prior: stay WebCodecs-only until a concrete need (4K, batch, ProRes)
outweighs the bundle/licensing cost. The seam is already right: a
sidecar encoder would sit behind the same `exportScene` contract,
selected by platform, with frames still produced by the deterministic
stepper. Revisit when the desktop app ships export UI.

## Verification (2026-12-19)

- Unit: 14 tests (schedule, validation/caps, manifest purity/no-secrets,
  GIF byte parsing + byte determinism + transparency flags, node-env
  unsupported/cancelled paths).
- Headless Chrome 160 smoke (temp harness, not committed): probe all
  true; MP4 `ftyp isom` 96,624 B; WebM EBML 46,195 B; GIF89a 480×270
  162,698 B; transparent GIF; PNG 2× transparent 1280×720; 3D-scene PNG
  via Three composite; transparent+3D `unsupported`; mid-export GIF
  cancel rejects `cancelled`. Vite emits `gif-worker-*.js` chunk.
- Unverified: real-device Android Chrome, Safari, Firefox, hardware
  encoder quirks, very long exports near caps.

## Download audit (wave 4, stream D, 2026-12-21)

Every user-facing export audited against: progress indication, dated
title filename (`<slug>-YYYY-MM-DD.<ext>`), primary Download action,
toast success with path / failure with reason, web + Android
(save-port) paths. All saves go through the platform save port
(`platform/saveFile.ts`): anchor download on web, Rust
`save_export_file` to Downloads in Tauri/Android, clipboard fallback
for text payloads when saving fails. No export path is silent.

| Export | Progress | Filename | Primary action | Toast | Gaps fixed |
| --- | --- | --- | --- | --- | --- |
| MP4/WebM/GIF/PNG | bar + % + frames, cancel | `slug-date.ext` | **Download** encodes → auto-saves | saved path / encode error | was two-step (Export, then Download), undated name, error inline only, cancel silent |
| Manifest sidecar | instant | `slug-date.ext.manifest.json` | Manifest button after export | saved path / failure | inherits dated name |
| Narration .txt/.srt | with media export | `slug-narration-date.txt/.srt` | checkbox in panel, saved after media | per file; unavailable = error toast | did not exist; see stub note below |
| Artifact `.manimize.json` | "Preparing…" status | `slug-date.manimize.json` | Export artifact | saved path / failure + status line | undated name |
| Project JSON | instant | `scene-slug-date.json` | Export project | saved path / failure | was fixed `manimize-project.json` |
| Logs JSON | busy label + disabled | `manimize-logs-date.json` | Download (inspector) / one-tap Export logs (error cards) | saved path / failure + inline feedback | undated name, no busy state |
| Share-link copy | instant | n/a (URL) | Copy share link | "Share link copied." / error; selectable input fallback | none found |

Notes and honest limits:

- **Narration stub**: `artifact-ui/narrationScript.ts` on this branch
  is a marked coordinator replacement point. The panel codes against
  the frozen `narrationScriptText(scene)` / `narrationSrt(scene)`
  pure interface; the stub returns `null`, so the checkbox renders
  disabled with "unavailable for this scene" until the narration
  stream's implementation replaces the stub at integration. When it
  returns text, ticking the box downloads both files after the media
  file, each toasted.
- **3D scenes** export through the existing frame sampler (Three
  composite, see Caps above); transparent + 3D refuses visibly with
  `unsupported`. 3D determinism is the renderer stream's concern.
- **Android real download** (Tauri `save_export_file` → Downloads,
  toast shows the path) is unit-tested at the port seam and proven on
  web by `e2e/export-download.spec.ts` download-event assertions;
  the on-device path still needs Jo's retest on the realme.
- Media filename date is the UTC date of the manifest timestamp, so
  filename and manifest always agree; UI exports use the local date.
