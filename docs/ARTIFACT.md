# Artifacts: multi-diagram documents, files, prompt layering

Jo (2026-12-20): "There should be export and import artifact file. An
artifact should be able to contain multiple diagrams. An artifact should
be able to include text explanations: Artifact Prompt is injected after
system prompt and custom user prompt/customization"

Wave 3 stream C delivered the core (model, file format, prompt layering,
LLM envelope, conversation ownership). Stream D builds the UI on the APIs
below; no artifact UI ships in this stream.

## Model (`@manimize/ir`, `packages/ir/src/artifact*.ts`)

The artifact lives in `@manimize/ir` because it embeds Scene IR; llm and
web depend on ir, never the reverse.

```ts
interface Artifact {
  schemaVersion: 1;
  id: string;
  title: string;              // 1..300 chars
  artifactPrompt: string;     // "" = none, cap 4_000 chars
  blocks: ArtifactBlock[];    // ordered, 1..50, at most 20 diagrams
  metadata: { createdAt: string; updatedAt: string };  // ISO-8601
}
type ArtifactBlock =
  | { kind: "diagram"; id: string; title?: string; scene: Scene }
  | { kind: "text"; id: string; markdown: string };   // cap 20_000 chars each,
                                                      // 100_000 total
```

Caps live in `ARTIFACT_LIMITS`. `validateArtifact(input)` never throws:
zod schema (unknown fields stripped — tolerant import) + semantic checks
(duplicate block ids, every diagram through `validateScene`, diagram and
markdown caps). Nested scene objects stay strict via `sceneSchema`.

Pure block operations (`artifact-ops.ts`) return
`{ ok: true, artifact } | { ok: false, reason, message }` and take an
injected `at` timestamp (callers own the clock):
`addArtifactBlock` (optional index), `removeArtifactBlock` (keeps ≥1
block), `moveArtifactBlock`, `replaceArtifactBlock`, `editTextBlock`,
plus `withArtifactPrompt` / `withArtifactTitle` in `artifact-helpers.ts`.

Helpers: `artifactFromScene(scene, { at, id?, artifactPrompt? })` migrates
a single scene to a one-diagram artifact (block id `diagram-1`);
`artifactWithScene(artifact | null, scene, at)` reconciles the first
diagram with scene edits and returns the same reference when unchanged;
`artifactBlockCounts`, `firstDiagramBlock`, `firstDiagramScene`;
`hashArtifact` is SHA-256 over stable-stringified content (metadata
timestamps excluded, so re-export keeps the hash).

## File format: `.manimize.json`

Plain JSON — diffable and hand-editable, no compression (share links
remain the compressed single-scene path):

```json
{
  "format": "manimize-artifact",
  "schemaVersion": 1,
  "exportedAt": "2026-12-20T09:00:00.000Z",
  "contentHash": "<sha-256 hex>",
  "artifact": { "...": "Artifact as above" }
}
```

- `serializeArtifactFile(artifact, exportedAt): Promise<string>` —
  validates + normalizes first; re-serializing a parsed file with the
  same `exportedAt` is byte-stable. `artifactFileName(artifact)` gives
  `<slug>.manimize.json`.
- `parseArtifactFile(text)` — hostile-import validation, never throws.
  Returns `{ ok: true, artifact, preview, warnings }` or
  `{ ok: false, reason, message }` with reason one of `too-large`
  (4_000_000 UTF-8 bytes), `invalid-json`, `bad-format`,
  `unsupported-version`, `forbidden-field`, `invalid-artifact`.
  - Forbidden secret fields (`ARTIFACT_FORBIDDEN_KEYS`: apiKey,
    authorization, password, secret, token, … compared case-insensitively
    ignoring `-`/`_`) are rejected at any depth. Keep this list in sync
    with `SHARE_FORBIDDEN_KEYS` in `apps/web/src/share/config.ts` (ir
    cannot import web).
  - Unknown fields at file/artifact/block/scene-top level are dropped
    with a warning naming them; nested scene strictness is preserved.
  - Content-hash mismatch **warns but imports**: the hash is an integrity
    hint against accidental corruption, not a signature, and hand-edited
    files are a supported workflow. Missing hash also warns.
  - A bare artifact object (no file envelope) imports with a warning.
- `artifactPreview(artifact)` / parse result `preview`:
  `{ id, title, blockCount, diagramCount, textCount, hasArtifactPrompt,
  createdAt, updatedAt }` — enough for an import-confirmation dialog.

## Prompt layering (`@manimize/llm`, `pipeline/prompt-layers.ts`)

Exact precedence order, assembled by `assemblePromptLayers(input)`:

1. **system** — envelope contract, IR schema, safety rules. Always wins.
2. **custom-user** — the user's global custom prompt/customization
   (`AppSettings.customUserPrompt` / `SettingsView.customUserPrompt`,
   persisted under `manimize.customUserPrompt.v1`, cap
   `CUSTOM_USER_PROMPT_LIMITS.maxChars` = 4_000).
3. **artifact** — the current artifact's `artifactPrompt`.
4. **conversation** — this turn's request + current scene JSON + artifact
   outline (block ids/kinds, full text markdown, diagram scenes
   summarized; the first diagram is the current scene in full).

Empty custom/artifact layers are omitted. Each layer is
`{ name, text, chars }` where `text` is exactly what is sent (header +
precedence note included), so an inspector can render the real prompt.
`promptLayersToMessages` merges layers 1–3 into one system message
(several providers accept only one system block; order inside it
preserves precedence) and layer 4 into the user turn; history goes
between. Generation wiring: `GenerationInput.customUserPrompt` +
`GenerationInput.currentArtifact` (both optional, backward compatible).

## LLM envelope extension

Two new kinds, backward compatible (scene/patch/explain/clarify/python
unchanged; kind inference also recognizes artifact shapes):

- `{"kind":"artifact","artifact":{title, artifactPrompt?, blocks:[...]},"note":...}`
  — complete new artifact. Bookkeeping the model may omit
  (`schemaVersion`, `id`, `metadata`, block ids, `artifactPrompt`) is
  filled deterministically and reported as auto-fixes. Every diagram
  goes through the same auto-fix + validation + generation caps as a
  scene envelope. At least one diagram block is required (text-only
  answers stay `explain`).
- `{"kind":"artifact-patch","ops":[...],"note":...}` — block edits
  against `ValidateOptions.currentArtifact` (absent → `missing_artifact`
  issue): `add-diagram`, `add-text` (optional `index`, omitted appends),
  `edit-text`, `edit-diagram`, `remove-block` (last diagram cannot be
  removed), `move-block`, `set-title`, `set-artifact-prompt`. Ops apply
  in order via the pure ir operations; a failing op rejects the envelope
  with `ops[i]` in the path for repair. Cap `PIPELINE_CONFIG.maxArtifactOps`
  = 50.

System-prompt guidance: one idea that fits one scene stays scene/patch;
split into an artifact for comparisons, stages/steps, before/after, or
crowded distinct quantities — one diagram per idea, short markdown text
before/between diagrams. Structured-output JSON schemas cover both new
kinds (`artifactJsonSchema` exported).

`GenerationResult` gains `artifact: Artifact | null` and
`artifactOps: ArtifactBlockOp[] | null`; for artifact kinds `scene` is
the first diagram scene, so existing stage/slider code keeps working.
Quality-gate repair still runs only for scene/patch/python turns.

## Conversation ownership (web)

- `ChatProject.artifact: Artifact | null` and
  `ProjectSnapshot.artifact: Artifact` (always present after
  normalize/load). Older records, project exports and share-link adoption
  migrate from their scene; invalid stored artifacts reject the record.
  Account sync carries the artifact through its allowlist payload.
- Session state (`useChatSession`): `session.artifact`,
  `session.replaceArtifact(artifact)` (stage follows first diagram).
  Snapshots reconcile the first diagram with scene edits
  (`buildSnapshot`), so undo/slider/patch edits never leave scene and
  artifact disagreeing on disk. Undo history is still scene-only.
- Generation: `runGeneration` accepts `currentArtifact` /
  `customUserPrompt`; outcome `artifact` is stored on the conversation
  and on the assistant message (`ChatMessageView.artifact`,
  `StoredMessage.artifact`). Turn outcomes `artifact` /
  `artifact-patch` persist like other kinds.
- Settings: `settings.setCustomUserPrompt(prompt)` on the settings
  controller (stream D adds the field UI); value is
  `settings.settings.customUserPrompt`.

## Eval

Suite grows 100 → 110 tasks: new `artifacts` category (5 create with a
multi-diagram semantic check — ≥2 diagrams + ≥1 text — and 5
artifact-patch). Mock LLM returns deterministic artifact envelopes
(`scripts/mock-artifact.ts`). Mock gates verified 2026-12-20:
`bun scripts/eval.ts --mock` 30/30, `eval100 --mock --category
artifacts` 10/10. Live-key artifact eval still needs Jo's key.

## Limits / open items for the integrator

- No artifact UI yet (stream D): block list rendering, text/diagram
  editing, export/import buttons, artifact-prompt + custom-prompt fields,
  prompt-layer inspector (`assemblePromptLayers` is ready for it).
- Share links and concepts remain single-scene; artifact sharing is the
  `.manimize.json` file.
- Intent routing (decision hooks) does not yet route to artifact kinds;
  the model chooses from the system prompt + artifact outline.
- Partial-streaming preview renders scenes only, not partial artifacts.
