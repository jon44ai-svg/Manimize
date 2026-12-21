# User flows

Written 2026-12-21 (wave 4, stream A: landscape UI + user flows), from
Jo's wave-4 ask: "Improve the ui on landscape. plan user flows. Enable
3d rendering and color, narration, speech recognition for transcribing
prompts, export with download".

This map describes the build at `f4ee5dc` (wave 3) plus this stream's
landscape/first-run changes on `feat/w4-landscape`. Flows owned by
sibling wave-4 streams — 3D rendering + color, narration, speech
recognition, export-with-download hardening, LLM prompt — are marked
**planned (sibling stream)** where they are not in this tree yet; their
steps below are the intended flow, not a claim about this branch.

## Screens (vocabulary used below)

- **Gallery** (`/`), **Papers** (`/papers`), **Concepts** (`/concepts`):
  browse entry points; a concept opens its scene.
- **Chat page** (`/chat`): the app. Four panels — **Chat**, **Stage**
  (the artifact document: text + diagram blocks; a single scene is a
  one-diagram artifact), **Settings**, **Inspector** (scene summary,
  prompt layers, decision log, logs).
  - Desktop: conversation sidebar + chat + stage + side panel columns.
  - Portrait phone: one panel at a time, bottom nav, conversation
    drawer (☰). A newly generated scene auto-switches to Stage.
  - Landscape phone (this wave): chat and stage side by side, slim
    side rail instead of the bottom nav, settings/inspector full-width
    two-column, fullscreen stage toggle, artifact text column beside
    sticky diagram column.
- **Share page** (`#/s/<payload>`): a shared scene, playable without
  the chat, with "open in chat" and export.
- **Composer**: prompt box with Send/Cancel, slash commands
  (`/explain`, `/python`, `/export`, `/new`, `/help`), draft autosave
  per conversation.

## 1. First run: key → model preselect → first scene (< 1 min)

Steps:

1. Open the app → Chat page. Welcome message explains BYOK (bring
   your own key; requests go directly from this device to the
   provider).
2. First-run hint (this wave) names the one next action — "Add your
   <provider> API key…" — with an **Open Settings** button, replacing
   the example-prompt chips until the provider can generate.
3. Settings → provider card: pick provider (preset), paste API key,
   optionally remember it on this device. A model is preselected from
   the built-in shortlist, so first use does not wait on a model-list
   fetch; "fetch models" refreshes the list with a stale/cache label.
4. Back to Chat (rail/bottom nav/tab): example chips are back; tap
   one or type a prompt → Send.
5. Streaming turn with status + elapsed time; scene lands on Stage
   (portrait auto-switches; landscape/desktop already show it).

Friction in current build:

- Before this wave, example chips were shown even with no key: tapping
  one produced an error turn ("Add an API key…") instead of guidance.
  **Fixed this wave** (first-run hint, `first-run-hint`).
- Settings is a long card stack in portrait; the key field is in the
  first card, but account/custom-prompt cards push total length.
  Landscape now shows two columns; portrait unchanged. Parked:
  a dedicated first-run wizard — the hint + summary strip cover the
  path without a new screen to maintain.
- Model preselect exists (wave 3) but is invisible until Settings or
  the model selector is opened. The hint now says a model is
  preselected. Parked: showing the preselected model name in the hint
  (needs the shortlist label plumbed into ChatPanel; small follow-up).

## 2. Create a scene

Steps:

1. Chat → type a description ("Animate a pendulum and show its
   energy") or tap an example chip → Send (accent primary action).
2. Turn streams: status, repair/patch notices, token usage + cost
   counted from the provider response; Cancel stops the turn.
3. Scene appears on Stage: play/pause, seek, parameter sliders,
   pan/pinch-zoom + zoom buttons, undo/redo, timeline/tempo editor,
   Export/Share buttons. Scene card in chat jumps to Stage.
4. Landscape: chat stays beside the stage, so the next prompt can be
   typed while watching; **⛶ Fullscreen** expands the stage
   (native fullscreen where available, overlay fallback in WebViews).

Friction:

- Portrait: generation auto-switches to Stage, so reading the reply
  text means switching back. Accepted: the scene is the point; the
  scene card + reply are one tap away. Landscape removes the tradeoff.
- Artifact chrome (title, export/import, jump nav) sits above the
  first diagram, so on a short landscape screen the canvas starts
  below the fold. **Mitigated this wave**: compact title row,
  Export/Import share a row, diagram-only artifacts span full width,
  canvas sized by height. Parked: collapsing artifact chrome behind a
  disclosure (artifact components are the narration stream's surface
  this wave).

## 3. Create a multi-diagram artifact

Steps:

1. Ask for an explanation with several diagrams ("Explain circles
   with a unit-circle diagram and an orbit diagram"), or build up:
   Stage → **Add text block** / **Add diagram**, rename diagrams,
   reorder with ↑/↓, remove with ✕.
2. Text blocks are markdown + KaTeX; edit in place, save.
3. Artifact prompt editor (Stage, bottom) sets per-artifact
   instructions; prompt layers are system → custom user prompt
   (Settings) → artifact prompt → conversation, visible in Inspector.
4. Reading: portrait stacks blocks; landscape (this wave) pairs text
   column with sticky diagram column; jump nav scrolls to a diagram.

Friction:

- Landscape pairing is a CSS grid over flat block siblings: text and
  diagram pair row by row, so a short text block beside a tall
  diagram leaves a gap in the text column. True continuous text flow
  beside a sticky diagram needs DOM grouping of blocks. Parked with
  reason: artifact components belong to the narration stream this
  wave; revisit after it lands.
- Adding a diagram appends a starter scene; there is no "ask the
  model to fill this diagram" button — the user prompts in chat and
  the model edits the artifact. Parked: per-diagram prompt action
  (LLM-prompt stream territory).

## 4. Edit / patch

Steps:

1. Chat → describe the change ("Make it red", "add a tangent line")
   → the model patches the scene/artifact; preview shows while
   generating, then commits.
2. Direct edits: sliders (parameters), timeline/tempo, diagram
   rename, text edit, artifact title — all persist with the
   conversation.
3. Undo/redo on Stage for scene history; message actions in chat:
   copy, rate, edit-and-resend.
4. `/explain <topic>` answers in text without touching the scene;
   `/python <scene>` routes through the Python sandbox escape hatch.

Friction:

- Undo covers scene edits, not artifact block structure (add/remove/
  reorder has no undo; removal only toasts "Block removed.").
  Parked: artifact-level undo stack (needs artifact state ownership
  decision, not a layout change).
- Which diagram a chat patch will touch in a multi-diagram artifact
  is implicit. Parked: "target diagram" affordance (LLM-prompt
  stream).

## 5. Narrate / play through

**Planned (sibling stream: narration).** Not in this tree.

Intended flow: Stage → Play-through/Narrate → the artifact plays
diagram by diagram, text blocks read aloud (or shown as captions)
while each diagram animates; pause/skip per block; landscape reading
layout (text beside sticky diagram) is the visual half of this flow
and ships in this stream. Friction to watch when it lands: audio
must stop on panel switch/rotation, and narration state must survive
the stage gate unmounting offscreen diagrams.

## 6. Export + download

Steps (current build):

1. Stage → **Export** (or `/export`, or scene-card export) → export
   panel: format (MP4/WebM/GIF/PNG), size, timing/tempo, then run.
2. Progress with cancel; result offers download/share. Every export
   routes through the platform save port: browser download on web,
   Downloads folder + toast on Android — visible success with path,
   or visible failure, never silence (wave 3).
3. **Share** → copyable share link (scene in URL hash) and/or file.

Friction:

- Export panel is a bottom sheet in portrait; in landscape it now
  sits right of the rail with three-column fields (this wave, layout
  only). Export logic/download hardening is **planned (sibling
  stream: export)** — including verifying the download path on the
  real device again after wave 3's fix.
- Long exports block the stage panel. Parked: background export queue
  (export stream's call).

## 7. Share / import artifact file

Steps:

1. Stage → **Export artifact** → `.manimize.json` file (content hash,
   secret scan; no API keys) via the platform save port.
2. Import: Stage → **Import artifact** (file picker or drag-drop) →
   preview modal (title, diagram/text counts) → **Adopt** replaces
   the current artifact, or Cancel with "nothing changed" status.
3. Project-level export/import (all conversations, no keys) lives in
   the conversation drawer.
4. Share link (`#/s/…`) opens the scene read-only; "open in chat"
   adopts it into a conversation.

Friction:

- Adopt replaces the current artifact in place; there is no
  "import as new conversation" choice. Parked: needs conversation
  model decision; preview modal at least makes the replacement
  explicit.
- Deep links into the Android app exist; a `.manimize.json` opened
  from a file manager is not yet an entry point. Parked: Android
  intent filters (APK stream).

## 8. Offline / APK

Steps:

1. Android: install the sideloadable APK (same package/signing each
   release, upgrades in place); web: open the Pages site, optionally
   install via the web manifest.
2. Offline: the APK bundles the app + Pyodide, so UI, saved
   conversations, scenes, sliders, and Python sandbox work offline;
   generation needs network (BYOK provider call from the device).
3. Update check in Settings; account sync (magic link + OTP) syncs
   artifacts only — BYOK keys never leave the device. Sync needs
   Jo's manual Supabase setup step (docs/M5-ACCOUNTS.md).

Friction:

- Web build has a manifest but no service worker, so "installable
  offline web app" is not true yet; the APK is the offline path.
  Parked: service worker + cache strategy (separate stream; must not
  serve stale builds — wave history shows update prompts matter).
- Landscape in the APK WebView is unverified on Jo's realme; this
  stream verifies headless Chromium at 844×390/915×412 only. The
  fullscreen toggle's native path may refuse in WebView — the overlay
  fallback covers it, but feel (keyboard resize mode, notch) needs
  the device pass.

## 9. Error recovery: provider fail → logs export → retry stronger model

Steps:

1. A failed turn renders as a collapsed history card with the
   provider's structured error detail preserved (status, message),
   raw output behind a disclosure, and **Retry** re-sending the same
   prompt. Validation/import failures show the live error box.
2. Error card offers one-tap log export; Inspector → Logs shows
   entries, download/share, import for inspection, clear. Exports
   never contain API keys.
3. Retry with a stronger model: model selector in the chat header
   (favorites, pricing/throughput, OpenRouter routing pin/only/
   ignore, served-by logging) or Settings provider card; then Retry.
   Reliability warnings flag models known to struggle with structured
   output.
4. Degradation is automatic where possible: structured-output mode
   walks strict schema → looser → prompt-only on provider 400/422,
   malformed output is salvaged/repaired before another paid call,
   and usage is counted even on failed turns.

Friction:

- "Retry with stronger model" is two manual steps (switch model,
  tap Retry) and the error card does not suggest a model. Parked:
  one-tap "retry with <recommended model>" on the error card —
  recommendation data is still unverified seeds (wave 3), so
  suggesting one now would overclaim.
- Logs live in Inspector, two taps from the error; the error card's
  log-export shortcut mitigates. Landscape keeps Inspector one rail
  tap away with two-column cards (this wave).

## 10. Voice prompt

**Planned (sibling stream: speech recognition).** Not in this tree —
the composer has no microphone button yet.

Intended flow: Composer → mic button → speak → transcript lands in
the composer as editable draft text (never auto-sent) → review →
Send. Landscape relevance from this stream: the composer stays
pinned above the keyboard/visual viewport in split view, and the
rail layout leaves the composer row full chat-column width, so a mic
button beside Send fits without reflowing the stage. Friction to
watch: WebView speech-recognition availability varies; the fallback
must be a visible "not available here", not a dead button.

## Cross-cutting: navigation, back, primary actions

- Panels: bottom nav (portrait), side rail (landscape, this wave),
  toolbar + columns (desktop). The active panel is always named by
  the nav; landscape drops the redundant "Chat" heading to give the
  model selector width.
- Back behavior: browser/Android back leaves the chat page (panel
  state is not in history); drawer closes via backdrop tap; model
  menu via Escape; fullscreen via Escape/back (native) or the exit
  button (overlay fallback). **Parked**: panel-level history entries
  so back returns Chat←Stage←Settings — needs router integration and
  a decision on what back means mid-generation; not a layout-only
  change.
- Primary actions (this wave, landscape): Send is accent-filled
  (already true everywhere); Play and Export artifact now carry the
  accent in landscape, Add diagram is accent-outlined, first-run
  Open Settings is accent-filled. Portrait colors unchanged.
- Empty states: first-run hint (flow 1); conversation drawer hint;
  artifact with no blocks says how to add one; decision log and logs
  name their empty state. Parked: empty Inspector before first scene
  still shows the starter scene summary (truthful, but noisy).
