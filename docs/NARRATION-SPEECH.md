# Narration + speech recognition (wave 4, stream C)

Narration play-through for artifacts (text-to-speech) and composer
dictation (speech recognition), English + Hebrew, on web and Android.
Implemented 2026-12-21 on `feat/w4-speech`.

## What the user gets

- **Narration panel** in the artifact view: Play / Pause / Resume /
  Previous / Next / Stop. Text blocks are spoken (explicit `narration`
  script if set, else markdown stripped to speakable text: code fences
  and display math dropped, links keep labels, inline math keeps its
  words). Diagram blocks hold for a configurable dwell (default 4s).
  The current block is outlined (`data-narration-current`) and scrolled
  into view. Voice, rate (0.5–2×), pitch, language (en/he) and dwell
  persist per-device in localStorage (`manimize.voice-settings.v1`),
  also editable in Settings → Voice.
- **Per-block script editor** ("Edit scripts"): typing stores
  `narration` on the text block; it round-trips through the artifact
  file (`.manimize.json`) and changes the content hash. Absent
  narration stays absent — pre-wave-4 artifacts hash identically.
  Cap: 20,000 chars/block (`ARTIFACT_LIMITS.maxNarrationChars`).
- **Mic button** in the composer with EN/עב language picker.
  Interim transcript streams into the draft, finals commit; the text
  is editable and **never auto-sent**. Editing mid-dictation stops
  dictation and keeps the user's text.
- **Script export**: `narrationScriptText(artifact, config?)` and
  `narrationSrt(artifact, config?)` in
  `apps/web/src/artifact-ui/narrationScript.ts` (frozen surface for
  the export stream). Cue timings are estimates: words-per-minute
  (default 150, rate-adjusted by caller) + diagram dwell + 0.4s gap.

## Export honesty: no voice track in MP4

Text-to-speech audio **cannot be captured reliably in the browser**:
`speechSynthesis` renders to the system audio output with no
`MediaStream`/recording tap, and Android `TextToSpeech` synthesis to
file is engine-dependent and unavailable through the WebView. So
exports carry the narration **script (.txt)** and **timed subtitles
(.srt, estimated timings)** instead of a voice track. The narration
panel says this in the UI. A real voice track would need a cloud TTS
API (BYOK) or native `synthesizeToFile` plumbing — future work, not
faked here.

## Engines and honest availability

Ports in `apps/web/src/platform/speechTypes.ts`; selection with
fallback in `speechPort.ts`. The UI always names the active engine.

| Runtime | TTS | Dictation |
| --- | --- | --- |
| Chrome/Edge web | Web Speech API | Web Speech API (server-backed: audio may go to the browser vendor — the mic message says so) |
| Safari web | Web Speech API | prefixed SpeechRecognition where present |
| Firefox web | Web Speech API (voice list varies) | **unavailable** — mic explains on tap |
| Android app (Tauri) | native `TextToSpeech` via plugin; falls back to WebView `speechSynthesis` if native unavailable | native `SpeechRecognizer` via plugin (RECORD_AUDIO runtime permission); WebView recognition as fallback |
| Desktop Tauri | WebView speechSynthesis (WebView2 yes; WebKitGTK often no → unavailable message) | usually unavailable → explained |

Details that matter:

- **Android TTS cannot pause.** Status reports `supportsPause:
  false`; the player stops on pause and restarts the current block on
  resume. The panel says so next to the engine label.
- **Missing voice data** (e.g. no Hebrew voice installed): web
  adapter picks a same-language voice if present; the UI warns when
  the voice list has none for the chosen language. Native speak
  rejects with "No he-IL voice data installed…" instead of silently
  using a wrong-language voice.
- **Permission denied** (mic) surfaces verbatim in both adapters.
- Long text is chunked at sentence boundaries (≤180 chars) because
  desktop Chrome stalls on long utterances.

## Native Android implementation

Tauri v2 mobile plugin crate at
`apps/desktop/src-tauri/plugins/speech/` — chosen over committing
`gen/android` (docs/ANDROID.md's earlier note) because a plugin's
Android library + manifest merge into the generated project, keeping
`gen/` gitignored. Kotlin: `SpeechPlugin` (@TauriPlugin, RECORD_AUDIO
permission alias), `TtsEngine`, `RecognitionEngine`. The webview never
invokes plugin commands: app Rust commands (`src/speech.rs`:
`speech_capabilities`, `speech_tts_voices`, `speech_tts_speak`,
`speech_tts_stop`, `speech_recognition_start/poll/stop`) validate
inputs (language allowlist en-US/he-IL, 20k char cap, rate/pitch
clamps) and call Kotlin via `run_mobile_plugin`. Recognition interim
results are **polled** every 300ms (this codebase's bridge has no
event channel). `speech_tts_speak` blocks on a `spawn_blocking`
thread until the utterance-progress callback resolves it.

`capabilities/default.json` gains `speech:default`, which grants no
webview plugin commands (empty permission set) — explicitness only.

### Unverified without a device build (needs Jo's realme)

The VM has cargo but no GTK system libs (`gdk-3.0` missing), no
Android SDK/NDK, and no JDK guarantee, so **neither `cargo check` nor
the Kotlin/Gradle build could run here**. Best-effort points to check
on first APK build:

1. Plugin Gradle template values (`compileSdk = 34`, core-ktx
   1.13.1, `:tauri-android` project name) vs the generated project.
2. `requestPermissionForAlias` / `microphonePermissionCallback` /
   `getPermissionState` signatures in the pinned Tauri Android lib.
3. `JSObject.put(String, List<JSObject>)` for the voices array.
4. Whether `speech:default` capability resolves (empty permission
   set) at `generate_context!` time.
5. On-device: Hebrew TTS voice presence on the realme, dictation
   permission flow, interim poll smoothness, narration highlight
   scroll in the WebView.

If the native path fails on device, the frontend probe falls back to
WebView speech APIs and labels them — narration/dictation degrade,
they do not silently break.

## Tests

- Unit (mocked adapters): settings parse/persist, spoken-text
  stripping, chunking, transcript merge, web TTS/recognition fakes,
  native IPC fakes, composite fallback, player state machine
  (play/dwell/skip/pause both engine kinds), script/SRT timing,
  IR narration field (hash stability + file round-trip).
- E2E `e2e/speech.spec.ts`: mocked `speechSynthesis` +
  `SpeechRecognition` via `addInitScript` — play-through + script
  edit, dictation interim→final without sending.
