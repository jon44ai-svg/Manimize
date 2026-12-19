# Share links & export UI (M3, Stream F)

## Share link format

```
https://jon44ai-svg.github.io/Manimize/chat#/s/v1g<base64url>
```

- The payload lives in the URL **hash**, so it is never sent to GitHub
  Pages: neither the SPA 404 fallback nor the TanStack Router basepath
  (`/Manimize/`) can mangle it, and no server stores anything.
- Payload: `v<version><marker><base64url>` where marker `g` is
  gzip (CompressionStream) and `r` is raw UTF-8, used when compression
  APIs are unavailable. The decoded JSON envelope is exactly
  `{ "v": 1, "kind": "manimize.scene", "scene": <Scene IR> }`.
- Caps (`apps/web/src/share/config.ts`): 8,000 payload characters,
  262,144 decoded bytes (enforced while decompressing). A scene too
  large for a link gets a clear message pointing at project-file
  export instead.
- The payload contains the scene only — no chat messages, provider
  config, or API keys exist in the shape. Decoding rejects envelopes
  with extra keys or credential-like keys at any depth, then runs the
  IR schema validator (`validateScene`). Decoding never evals.

## Opening a link

The router wraps every route in `ShareGate`
(`apps/web/src/share/ShareScenePage.tsx`). A `#/s/...` hash renders the
shared scene on the normal stage (sliders, pan/zoom, export, re-share)
instead of the routed page; an invalid link shows a friendly error and
the app still loads.

"Open in chat" adopts the scene as the current project so it can be
patched by prompting. Chat state is owned by `useChatSession`, which
the router cannot reach, so adoption writes the scene into the
autosave project slot (`projectStore`, id `current`, no provider
config/keys) and reloads into `/chat`, whose restore path picks it up.
This only happens on an explicit tap — opening a link never overwrites
saved work — and the page warns that it replaces the current saved
project. In `?mock=1` mode autosave restore is disabled, so adoption
lands on the starter scene there.

## Export panel

`apps/web/src/export-ui/` — reachable from the stage's Export/Share
buttons (`export-open` / `share-open`), a bottom sheet above the phone
bottom nav, a card on desktop. Format (MP4/GIF/PNG, WebM when the
probe supports it), 720p/1080p preset, 16:9 / 1:1 / 9:16 aspect with
derived dimensions shown, 30/60 fps (GIF capped at 30 with a note),
trim in/out seconds, PNG transparent + 2x toggles. Progress bar,
cancel (AbortController), error display, download + manifest sidecar,
Web Share API with files when `navigator.canShare` allows, download
fallback otherwise.

The frame source is built from the live stage: scene + current slider
values (captured by value) + current pan/zoom, baked in via the same
`applyViewToFrame` transform the stage renderer uses, so the export
shows what was framed. `sceneHash` comes from `hashScene`, `seed` from
the scene.

### Encoder seam (Stream E integration)

`export-ui/runExport.ts` is the only file importing
`../export/index`, dynamically, so the panel renders and reports
"export engine unavailable" where the encoder is absent. UI-side
contract types live in `export-ui/types.ts` (structurally identical to
the frozen contract); the coordinator merges the encoder first, then
this UI, and verifies the shapes agree. Expected encoder exports:
`exportScene(source, settings, {signal, onProgress})`,
`exportPngStill(source, settings, atSeconds, options)`,
`probeExportSupport()`.

Test ids: `export-open`, `share-open`, `export-panel`,
`export-format`, `export-preset`, `export-aspect`, `export-fps`,
`export-trim-start`, `export-trim-end`, `export-transparent`,
`export-scale-2x`, `export-dimensions`, `export-start`,
`export-cancel`, `export-progress`, `export-download`,
`export-manifest-download`, `export-share`, `export-error`,
`export-engine-missing`, `share-link-copy`, `share-link-url`,
`share-page`, `share-error`, `share-open-in-chat`.

Not done: export entry on template scene pages (templates produce
frame IR directly, not an authoring Scene, so they need a different
frame-source builder; chat + shared scenes are covered).
