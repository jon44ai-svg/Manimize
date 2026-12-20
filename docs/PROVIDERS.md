# Providers — compatible LLM APIs (M2 stream A, 2026-12-19)

Jo's amendment: "Use compatible llm apis, not just openai and anthropic."
So Manimize speaks three protocol families, and a provider is just a
prefilled `ProviderConfig` (base URL + protocol + auth + capabilities).
Any endpoint speaking one of these dialects works via a custom config —
no code change per vendor.

## Dialects (`packages/llm/src/providers/`)

| Protocol | Endpoint | Structured output | Streaming |
|---|---|---|---|
| `openai-chat` | `POST {base}/chat/completions` | `response_format` json_schema / json_object, or forced function tool | SSE `choices[].delta.content` (+ tool argument fragments), `[DONE]` |
| `openai-responses` | `POST {base}/responses` | `text.format` json_schema / json_object, or forced function tool | typed SSE `response.output_text.delta`, usage on `response.completed` |
| `anthropic-messages` | `POST {base}/messages` | forced tool (`tool_choice: {type:"tool"}`), input = result JSON; `output_config.format` if configured json-schema | SSE `content_block_delta` (`text_delta` / `input_json_delta`) |

- Auth styles: `bearer` (`Authorization: Bearer …`), `x-api-key`, `none`
  (local servers send no auth header). `extraHeaders` are merged but can
  never override auth. Anthropic also gets `anthropic-version: 2023-06-01`
  and `anthropic-dangerous-direct-browser-access: true` (required for
  direct browser calls with a user key).
- `json-object` on Anthropic has no wire field, so it behaves as
  prompt-only there. Prompt-only everywhere means: no structured field,
  the pipeline parses fenced/raw JSON.
- Degradation (revised 2026-12-19 after Jo's live OpenRouter 400): any
  HTTP 400/422 while a structured field is on the wire walks the whole
  ladder — json-schema → json-object → prompt-only, tool-use →
  prompt-only — retrying each step, even when the message is generic.
  Aggregators wrap an upstream structured-output rejection as e.g.
  OpenRouter's "Provider returned error", so message-sniffing for
  `response_format`/`json_schema` (the old rule, one step only) missed
  exactly the failures it existed for. Attempts are bounded by the
  ladder (≤3 calls); an unrelated 400 (model-not-found, context length)
  pays at most two extra calls and then surfaces its own error. The
  retry never happens after a streamed delta (no duplicated text), and
  never for 401/403/404/429/5xx, network or abort failures, plain-text
  turns (no schema sent), or prompt-only providers. A mode proven after
  a rejection is remembered in-memory on the client instance, keyed by
  provider id + base URL + protocol + model + configured mode, so later
  turns skip the failing call; nothing is persisted, and an explicit
  settings change (different configured mode) is always re-tried fresh.
  Note the web app currently constructs a fresh client per generation
  turn, so the cache only pays off within a turn (repair attempts)
  until the client is hoisted to a shared instance.
- `listModels` is `GET {base}/models` for every dialect; it accepts
  `{data:[{id}]}`, `{models:[{id|name}]}` and bare-array shapes. Any
  failure throws `LlmError` so the UI falls back to a manually typed id.
- Errors are `LlmError` with code/status. The message carries the most
  detail the provider offered: `error.message` plus `code`/`type`/
  `status`/`param` tags and aggregator `error.metadata` (`provider_name`
  and the nested `raw` upstream message), composed and capped at 600
  chars (`providers/provider-error.ts`). If the degradation ladder is
  exhausted, the most detailed rejection seen is the one surfaced, not
  necessarily the last. All of it is sanitized before it can reach the
  UI (the exact key, `Bearer …` and `x-api-key …` values are redacted,
  redaction before truncation) and flows through the existing
  pipeline `error.message` → chat error banner path unchanged. Abort
  signals pass through; aborts map to code `aborted`, fetch failures
  to `network`.
- Non-streaming turns (or a JSON reply to a streaming request) still emit
  the full text once via `onTextDelta`.

## Usage accounting + reasoning (2026-12-19, Jo's "Tokens: ? in · ? out")

`TokenUsage` is `{inputTokens, outputTokens, costUsd, reasoningTokens}`,
every field `number | null`. Null means the provider did not report it —
never zero, never estimated. `costUsd` comes only from a provider-reported
`usage.cost` (OpenRouter); Manimize keeps no price table, so providers
without a cost field always report `costUsd: null`. Usage accumulates
(sums, null-aware) across repair calls and the empty-stream retry below,
and rides on `GenerationResult.usage` plus `usage` events. Reasoning text
accumulates separately on `ChatResult.reasoningText` (never emitted as
answer deltas, so partial-scene parsing never sees it).

| Dialect | Request | Parse |
|---|---|---|
| `openai-chat` | streaming: `stream_options.include_usage`; OpenRouter (preset id `openrouter` or host `openrouter.ai`): also `"usage": {"include": true}`, streaming and non-streaming | final chunk (empty `choices`) / response `usage`: `prompt_tokens`, `completion_tokens`, `completion_tokens_details.reasoning_tokens` (or flat `reasoning_tokens`), `cost` |
| `openai-responses` | nothing (usage is always on `response.completed` / the response object) | `input_tokens`, `output_tokens`, `output_tokens_details.reasoning_tokens` |
| `anthropic-messages` | nothing | `message_start` usage (input) merged with `message_delta` usage (output); `cache_creation_input_tokens` + `cache_read_input_tokens` are added to `input_tokens` (Anthropic reports them beside, not inside, it) when a base input count is present |

OpenRouter's usage accounting is opt-in per request: `include_usage`
alone does not turn it on, which is why real OpenRouter turns showed
"Tokens: ? in · ? out" before this fix. The `usage: {include: true}`
field is sent only to OpenRouter — strict compatible endpoints may
reject unknown fields. Assumption, not live-verified (no key in this
worktree): the opt-in shape and `usage.cost` follow OpenRouter's
documented usage accounting; the mock server reproduces it
(`usage.cost` only when opted in, deterministic 1µ$/token).

Reasoning capture per dialect: chat `delta.reasoning` /
`delta.reasoning_content` (`reasoning_details` only as a fallback so
providers sending both don't double-count; same fields on the
non-streaming message), Anthropic `thinking_delta` / `thinking` blocks,
Responses `response.reasoning_summary_text.delta` /
`response.reasoning_text.delta` and `reasoning` output items.

### Empty-stream policy

Reasoning models can stream only thinking and finish with no answer text
(Jo, 2026-12-19: "OpenRouter streamed no completion text"). Dialects
throw `EmptyCompletionError` carrying finish reason, reasoning text and
usage; the client layer (`providers/empty-retry.ts`, inside the
degradation attempt so every dialect benefits) retries **once
non-streaming, same structured mode**, then accumulates usage/reasoning
from both calls. Bounds and guards:

- Only when the empty result arrived over SSE. A non-streaming empty
  result, or a JSON reply to a streaming request, is already the whole
  answer — re-asking identically would not help.
- Never after an abort (user cancel or timeout): a cancelled turn stays
  cancelled.
- No answer delta can duplicate: reasoning never emits deltas, and the
  retry is the first answer text.
- A 400/422 from the retry still walks the degradation ladder (its
  code/status are preserved), so a turn is bounded by ladder modes × 2
  calls.
- If the retry also returns empty, the error states both finish reasons
  and the reasoning volume; if it fails, the (sanitized) provider detail
  is included. Reasoning text itself is never quoted into errors.


## Preset registry (verified 2026-12-19 against official docs)

Model is intentionally empty in every preset — ids churn; list models or
type one. Structured support can vary per model even where the endpoint
supports it (OpenRouter/Groq/Together especially). The OpenRouter preset
keeps the json-schema default: with the ladder + learned-mode cache it
self-heals per model at the cost of one doomed call on the first turn,
whereas defaulting lower would silently give up schema enforcement for
every model that does support it. The user can still lower the mode per
provider. OpenRouter's models endpoint also exposes per-model
`supported_parameters`, but using it would need a models fetch (and its
failure modes) before the first turn plus a wider `LlmPort` contract;
the reactive ladder reaches the same mode without either, so it stays
unused unless first-turn latency becomes a measured problem.

| Preset | Base URL | Auth | Structured | Source |
|---|---|---|---|---|
| OpenAI | `https://api.openai.com/v1` | bearer | json-schema | https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create |
| OpenAI (Responses) | `https://api.openai.com/v1` | bearer | json-schema (`text.format`) | same OpenAI reference (Responses) |
| Anthropic | `https://api.anthropic.com/v1` | x-api-key + version header | tool-use | https://platform.claude.com/docs/en/api/messages/create |
| OpenRouter | `https://openrouter.ai/api/v1` | bearer | json-schema (per-model) | https://openrouter.ai/docs/requests#request-headers |
| Google Gemini (OpenAI-compat, beta) | `https://generativelanguage.googleapis.com/v1beta/openai` | bearer (Gemini key) | json-schema | ai.google.dev/gemini-api/docs/openai |
| DeepSeek | `https://api.deepseek.com` (no `/v1`) | bearer | **json-object only** on chat | https://api-docs.deepseek.com/ and https://api-docs.deepseek.com/api/create-chat-completion/ |
| Groq | `https://api.groq.com/openai/v1` | bearer | json-schema (per-model) | https://console.groq.com/docs/openai and https://console.groq.com/docs/structured-outputs |
| Together AI | `https://api.together.ai/v1` | bearer | json-schema (per-model) | https://docs.together.ai/docs/inference/openai-compatibility and https://docs.together.ai/docs/inference/chat/structured-outputs |
| xAI | `https://api.x.ai/v1` | bearer | json-schema | docs.x.ai/developers/model-capabilities/text/structured-outputs |
| Mistral AI | `https://api.mistral.ai/v1` | bearer | json-schema | https://docs.mistral.ai/api/endpoint/chat |
| Ollama (local) | `http://localhost:11434/v1` | none (`requiresKey: false`) | prompt-only default | https://docs.ollama.com/llms-full.txt (OpenAI compatibility section) |
| LM Studio (local) | `http://localhost:1234/v1` | none (`requiresKey: false`) | prompt-only default | https://lmstudio.ai/docs/developer/openai-compat |

Notes / honest limits:

- Together's legacy host `api.together.xyz` also appears in older docs;
  the preset uses the current `api.together.ai`.
- Local presets default to prompt-only because structured support is
  model-bound; raise the mode per model if yours supports it. LM Studio
  auth is off by default — if enabled, switch the preset copy to bearer.
- Browser CORS is provider-dependent: some hosted endpoints may block
  direct browser calls; the Tauri HTTP proxy (stream F) is the escape
  hatch. This client itself is transport-agnostic (`fetchFn` injected).
- No live calls were made in tests (mock `fetchFn` only); wire shapes are
  from the docs above, not from captured traffic. The mock server
  reproduces the aggregator failure for e2e: models
  `mock-reject-json-schema` (generic 400 + `metadata.raw` while
  `response_format` is json_schema) and `mock-reject-structured` (same
  for any `response_format`) in `scripts/mock-llm.ts`, plus
  `mock-reasoning-only` (reasoning-only stream, answers non-streaming)
  and OpenRouter-style opt-in `usage.cost` for the usage/empty-stream
  paths above.

## OpenRouter routing (researched 2026-12-20, wave2 stream F)

Sources (official OpenRouter docs, read 2026-12-20):

- Provider routing guide:
  https://github.com/openrouterteam/docs/blob/HEAD/guides/routing/provider-selection.mdx
  (canonical page https://openrouter.ai/docs/features/provider-routing)
- Models API reference:
  https://openrouter.ai/docs/api/api-reference/models/get-a-model-by-its-slug
- Endpoints list request:
  https://openrouter.ai/docs/client-sdks/typescript/models/operations/listendpointsrequest

What the docs say, as implemented in `apps/web/src/model-intel/`:

- Routing is customized with a `provider` object in the Chat
  Completions / Responses / Messages request body. Fields used here:
  `order` (provider slugs tried in order), `allow_fallbacks` (default
  true; false = fail rather than use unlisted providers), `sort`
  (`"price"` | `"throughput"` | `"latency"`; setting it bypasses
  default routing), `max_price` (`{prompt, completion}` in USD per 1M
  tokens; endpoints above either cap are excluded, and the request
  fails if none remain). `order` outranks `sort`, so Manimize sends
  only one of them. Balanced = send neither: default routing weighs
  effective price, throughput, TTFT, rate limits, reliability.
- Per-model upstream endpoints:
  `GET https://openrouter.ai/api/v1/models/{author}/{slug}/endpoints`
  returns `{data:{id,name,endpoints:[...]}}`. Each endpoint carries
  `tag` (the exact slug `provider.order` accepts, including variants
  like `deepinfra/turbo`), `provider_name`, `pricing` (USD per token
  as strings; ×1,000,000 for $/1M), `context_length`,
  `max_completion_tokens`, `supported_parameters`, `quantization`,
  `status` (0 = operational, non-zero = degraded),
  `uptime_last_30m`, and percentile objects `latency_last_30m`
  (ms to first token) / `throughput_last_30m` (output tok/s) with
  p50/p75/p90/p99 — any of which may be null, shown as "stats
  unavailable" rather than estimated.
- Catalog: `GET https://openrouter.ai/api/v1/models` returns
  `{data:[{id,name,context_length,pricing,supported_parameters,
  top_provider:{max_completion_tokens}}]}`; pricing keys include
  `prompt`, `completion`, `input_cache_read`, `input_cache_write`,
  `internal_reasoning` (per-token USD strings).

Wiring status: settings UI + pure `buildOpenRouterRouting()` payload
builder are landed; merging the payload into the llm request body is
the coordinator/stream-A step specified in
docs/MODEL-INTELLIGENCE.md ("Coordinator wiring: routing payload").

Fireworks direct preset (2026-12-20): OpenAI Chat Completions base https://api.fireworks.ai/inference/v1 (https://docs.fireworks.ai/nexus/apis-and-sdks). OpenRouter inference-provider routing fields order/only/ignore/quantizations/allow_fallbacks/sort/max_price per https://openrouter.ai/docs/features/provider-routing; served-by from response provider/provider_name metadata.
