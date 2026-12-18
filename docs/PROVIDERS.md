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
  for any `response_format`) in `scripts/mock-llm.ts`.
