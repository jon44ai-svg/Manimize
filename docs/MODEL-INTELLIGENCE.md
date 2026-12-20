# Model intelligence (wave2 stream F, 2026-12-20)

Jo's request (2026-12-20 02:19 IST): "Favorite models, choosing
openrouter provider, viewing model pricing, throughout [throughput] and
estimated time per task, finding best model for tasks given your
analysis of tradeoffs per the 100 tasks."

Code: `apps/web/src/model-intel/**`, selector/settings wiring in
`chat/ModelMenu.tsx`, `chat/ModelFields.tsx`, `chat/ModelSelector.tsx`,
harness in `scripts/eval100*.ts`.

## Favorites

Star/unstar any provider+model pair from the selector menu (favorites
section, model rows, typed model), model-browser cards, and the
recommendation card. Favorites pin to the top of the selector across
providers (picking one switches provider + model), with a
favorites-only filter. Persisted in a localStorage sidecar
(`manimize.modelIntel.favorites.v1`) — no settings migration, never
synced/exported with keys (there are no keys in it).

## Pricing / throughput / ETA

Model browser (Settings → Chat provider, under the model chips):
compact cards, model ids wrap (no truncation), showing provider-reported
input/output/cache-read/cache-write/reasoning $/1M, context, max output,
structured-output support (from `supported_parameters`), locally
measured speed, and a per-task-type estimate (new scene / patch /
explain / python / repair): p50–p90 seconds and USD, sample size, and
basis label ("prior only" vs "prior + local samples").

- Pricing catalog: OpenRouter `GET /api/v1/models` (fetched on tap).
  Other providers have no catalog API wired, so cards say pricing/stats
  unavailable instead of inventing numbers; unknown price/speed sorts
  last, never as free/fast.
- Priors seeded from observed turns: scene attempt ~8k input / 2.5k
  output tokens, ~1.4 attempts; repairs are the costly tail (observed
  DeepSeek-v4.1-flash: 4 attempts, ~100s, 28–34k input tokens).
- Local stats: rolling samples per provider+model+task-type
  (`manimize.modelIntel.localStats.v1`, cap 40/bucket). Means are
  Bayesian-blended (prior = 4 pseudo-samples); p90 from samples at n≥5,
  else a prior spread factor.
- Provider-reported stats are labeled as such; locally measured speed
  is labeled "locally measured, n=…".

### Coordinator wiring: recordTurnStats

Call once per completed turn (success or failure), e.g. where turn
usage/elapsed are finalized in the generation turn runner:

```ts
import { recordTurnStats } from "../model-intel/localStats";

recordTurnStats({
  providerId: provider.id,
  model: provider.model,
  taskType, // "scene" | "patch" | "explain" | "python" | "repair"
  inputTokens: usage.inputTokens,   // null when unreported
  outputTokens: usage.outputTokens, // null when unreported
  costUsd: usage.costUsd,           // provider-reported only, else null
  wallMs: elapsedMs,
  attempts,                         // initial + repairs
  success,
  at: new Date().toISOString(),
});
```

Until wired, ETA stays "prior only" and local speed shows "no measured
turns yet" — honest, not fabricated.

## OpenRouter provider choice

Settings → Chat provider (OpenRouter only): strategy
(balanced = OpenRouter default routing / cheapest `sort:"price"` /
fastest `sort:"latency"` / highest-throughput `sort:"throughput"`),
pinned upstream providers in order (from the per-model endpoints list
with provider-reported pricing/uptime/latency/throughput; "stats
unavailable" when OpenRouter reports none), allow-fallbacks toggle,
max input/output $/1M caps. Persisted in
`manimize.modelIntel.openRouterRouting.v1`; the panel previews the exact
payload. Research + citations: docs/PROVIDERS.md "OpenRouter routing".

### Coordinator wiring: routing payload into packages/llm

`buildOpenRouterRouting(settings)` is a pure function
(`model-intel/routing.ts`) returning the `provider` object or null
(defaults). Stream A owns `packages/llm`; apply it where the request
body is built, gated on OpenRouter (preset id or host), mirroring
`openRouterUsageFields` in `packages/llm/src/providers/usage.ts`:

- `packages/llm/src/providers/openai-chat.ts` `buildBody(...)`:
  spread `...(routing === null ? {} : { provider: routing })` next to
  `...openRouterUsageFields(request.provider)`.
- `packages/llm/src/providers/openai-responses.ts` `buildBody(...)`:
  same spread (the `provider` object works on Responses too).

The settings must reach the llm layer: either extend `ProviderConfig`
with an optional routing field populated from
`loadRoutingSettings()` in the web layer, or pass it on the chat
request. Until wired, routing settings persist and preview but do not
yet affect requests — the panel says "Routing payload: …" so the state
is visible, and this doc is the wiring contract.

## 100-task eval + tradeoffs

Suite: 10 categories × 10 tasks (`model-intel/evalTasksA/B.ts`):
function plots, calculus, linear algebra, physics, probability, CS
algorithms, paper concepts, patch edits, explain, python-shim. Each
task: prompt, expected envelope kind, deterministic semantic checks
(keyword/parameter/python-code descriptors; no LLM judge).

Harness (Jo runs with own key; keys env-only, never printed/written):

```bash
bun scripts/eval100.ts --mock                 # harness smoke, no key
bun scripts/eval100.ts --dry-run              # prior-based cost/time estimate
MANIMIZE_EVAL_BASE_URL=https://openrouter.ai/api/v1 \
MANIMIZE_EVAL_MODEL=<model> MANIMIZE_EVAL_API_KEY=... \
bun scripts/eval100.ts --budget 2.00 --out eval100-results.json
```

- Dry-run estimate first (same priors as ETA cards; OpenRouter pricing
  fetched from the public catalog, else
  `MANIMIZE_EVAL_INPUT_PRICE_PER_M`/`_OUTPUT_PRICE_PER_M`).
- Budget cap checked before each task (provider-reported spend; exit 3
  when the cap stops the run). Resumable: existing records for the same
  provider+model in `--out` are kept and their tasks skipped; results
  are rewritten after every task.
- Up to 2 repairs per task; records capture valid-first-try, repairs,
  tokens, provider-reported cost, wall time.
- Output is `manimize.logs`-compatible (`format`, `version`, `entries[]`
  with `evalRecord`) plus an `eval` summary (per-model aggregates,
  Pareto frontier, recommendation). Import it in Settings → tradeoff
  view ("Import eval results").

Tradeoff view (Settings, under the model browser): per-category Pareto
frontier over success ↑ / cost ↓ / time ↓, recommendation with
reasoning, use-this-model + favorite actions. Before any eval data it
shows seed guidance labeled **UNVERIFIED**, grounded only in
pricing/capability signals and observed failures (DeepSeek-v4.1-flash
repair loop; meta/muse finish=length empty stream). No model gets a
performance claim without eval records.

## Test ids (for coordinator e2e)

`model-menu-search`, `model-menu-favorites-only`, `model-menu-sort`,
`model-menu-favorites`, `favorite-star-<providerId>-<model>`,
`model-browser`, `model-browser-search`, `model-browser-sort`,
`model-browser-task`, `model-browser-favorites-only`,
`model-browser-fetch-catalog`, `model-card-<model>`, `model-eta-<model>`,
`openrouter-routing`, `routing-strategy`, `routing-allow-fallbacks`,
`routing-max-prompt-price`, `routing-max-completion-price`,
`routing-fetch-endpoints`, `routing-pinned`, `routing-pin-<slug>`,
`upstream-<slug>`, `routing-payload-preview`, `tradeoff-view`,
`tradeoff-category`, `tradeoff-import`, `tradeoff-seed`,
`tradeoff-recommendation`, `tradeoff-use-recommended`, `tradeoff-table`,
`tradeoff-row-<model>`.
