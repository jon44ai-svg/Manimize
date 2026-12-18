# M2 contract (coordinator, 2026-12-19)

Binding interfaces: `packages/llm/src/types.ts`, tunables `config.ts`.
Streams own disjoint files; coordinator owns `packages/llm/src/index.ts`,
root/web wiring, router integration, final docs/README, push.

## Module map
- A providers: `packages/llm/src/providers/` — `presets.ts` (verified registry
  + `PROVIDER_PRESETS`, `presetById`), `client.ts` (`createLlmClient(): LlmPort`
  dispatching by protocol), `openai-chat.ts`, `openai-responses.ts`,
  `anthropic.ts`, `sse.ts`, `http.ts` (auth headers, error mapping, no key in
  errors/logs), tests with mock fetch per dialect incl. custom base URL +
  no-key local. Verify preset base URLs/auth from official docs; cite in
  `docs/PROVIDERS.md`; drop unverifiable presets.
- B decision: `packages/llm/src/decision/` — `presets.ts`
  (`DECISION_PRESETS`: TypeSafe Jev direct, OpenRouter systemone if verified,
  custom), `client.ts` (`createDecisionClient(): DecisionPort`),
  `points.ts` (the 5 decision points + heuristic fallbacks, pure functions
  taking `DecisionPort | null`), tests + mock fixtures. Verify exact
  request/response field names from official docs; cite in `docs/DECISIONS-API.md`.
- C pipeline: `packages/llm/src/pipeline/` — `prompt.ts` (system prompt from
  template catalog + IR schema summary + few-shot), `schema-json.ts`
  (JSON Schema for Scene + patch envelope), `patch.ts` (RFC 6902 apply/validate),
  `validate-output.ts` (parse fenced/raw JSON, Zod+semantic+caps+expression
  parse, template-id check), `generate.ts` (FSM + repair loop + streaming
  partial + decision-point wiring + usage), `fsm.ts`, tests with scripted
  fake LlmPort/DecisionPort.
- H ir: `packages/ir/src/expression.ts` (safe parser/evaluator, no eval;
  +x, params, pi/e, sin/cos/tan/exp/log/sqrt/abs/min/max/pow, ^ **),
  adapter plot sampling + timeline track interpolation (opacity/position),
  validate.ts expression-parse issue code, tests. Export from ir index.
- D ui: `apps/web/src/chat/` — ChatPage components (chat panel, stage for
  authoring Scene via sceneToFrame + sliders, settings for providers +
  decision provider, inspector JSON + decision log, history undo/redo,
  export/import buttons). Exports `ChatPage` from `apps/web/src/chat/index.tsx`.
  Coordinator adds `/chat` route + nav. Styles in `apps/web/src/chat/chat.css`
  imported by ChatPage (do not edit styles.css/router.tsx).
- E storage: `apps/web/src/storage/` — `keys.ts` (session/remembered key
  store, never exported), `projects.ts` (IndexedDB chats/scenes/snapshots/
  decision log; in-memory fallback), `settings.ts` (provider configs,
  selected model per provider, decision config), `transfer.ts`
  (export/import JSON, keys excluded by construction), tests (node-safe:
  inject storage backends).
- F tauri: `apps/desktop/src-tauri/` Rust commands: keychain get/set/delete
  (keyring crate), `http_request` proxy (reqwest, streaming not required —
  return body; document limit), capabilities; `apps/web/src/platform/`
  (`detect.ts`, `tauri-bridge.ts` typed invoke wrappers + FetchFn adapter,
  web fallback). cargo check must pass. CSP connect-src for provider calls
  from webview: document/adjust tauri.conf.json carefully.
- G gates/eval/e2e: `.githooks/pre-commit|pre-push`, `.oxlintrc.json`
  discipline rules (no any/as/non-null where oxlint supports, max-lines 150
  with documented exceptions for pre-existing files), `knip.json` + root
  script wiring proposal (coordinator merges package.json), `scripts/mock-llm.ts`
  (OpenAI-chat + Anthropic + systemone mock server, deterministic scenes),
  `scripts/eval.ts` + `scripts/eval-cases.ts` (20 prompts + decision cases),
  `e2e/chat.spec.ts` (mock server via env/query param), docs/M2.md user guide.

## Generation envelope (LLM output contract)
Model returns one JSON object: `{ "kind": "scene", "scene": {...} }` or
`{ "kind": "patch", "ops": [RFC6902...], "note": "..." }` or
`{ "kind": "explain", "text": "..." }` or `{ "kind": "clarify", "text": "..." }`.
Structured modes enforce via schema/tool; prompt-only parses fenced/raw JSON.

## UI testids (e2e contract)
chat-page, chat-input, chat-send, chat-cancel, chat-messages, chat-status,
provider-select, model-input, api-key-input, remember-key, settings-open,
decision-settings, scene-stage, scene-title, inspector-json, decision-log,
undo, redo, export-project, import-project, usage, generation-error,
template-hint. Mock mode: `?mock=1` on /chat preselects mock provider
(baseUrl from `?mockBase=` default http://127.0.0.1:8799/v1) + mock decision.

## Rules for every stream
Files ≤150 lines (split), no any/as/!/excessive ?/?. , indicative names,
config-not-magic, tiny functions, explicit FSM where lifecycle, truthful
comments, docs in docs/. Never log/print keys; errors must not echo keys or
Authorization headers. Run `bunx oxfmt <your files>`, your tests, and
`bun run --filter @manimize/llm typecheck` (or relevant package) before
reporting. Commit on your branch in logical chunks; do not push.
Worktree node_modules: run `bun install --frozen-lockfile` in your worktree
if needed (lockfile already includes @manimize/llm).

## Addendum 2026-12-19 00:31 IST (Jo: mobile UI, GH Pages, future APK)
- D ui: touch-first mobile layout is first-class: bottom nav (Chat/Stage/Settings/Inspector) at phone widths, >=44px targets, large sliders, touch orbit/pinch-zoom on stage, no hover-only affordances; desktop chat-left/stage-right preserved.
- G gates: Playwright mobile project (~390x844) e2e/chat-mobile.spec.ts (mock prompt->scene, patch, settings/key, inspector) + screenshots phone+desktop to test-results/m2-screenshots/; Pages workflow .github/workflows/pages.yml (build with base /Manimize/, upload-pages-artifact + deploy-pages, no LFS pull) — coordinator preflights PAT permissions before push.
- Coordinator: vite base from env, router basepath, 404.html SPA fallback copy at build, PWA manifest + icons if cheap, live Pages URL verification.
- APK: future only (dilemma D5); no desktop-only APIs outside ports.
