# Decision API (Jev / System One) — verified shapes

Verified 2026-12-19 against official TypeSafe and OpenRouter documentation
(sources at the bottom). No live call was made (no key available in this
worktree); request/response shapes below are from the docs, and the client is
covered by mock-fetch fixtures in `packages/llm/src/decision/client.test.ts`.

Jo's amendment (2026-12-19): "Also use jev compatible models for decision
points". Jev is TypeSafe's System One decision model: it takes structured
`state` plus typed `questions` and returns typed probabilistic `answers`
instead of generated text. Manimize uses it optionally — every decision point
has a deterministic fallback, so the app works with no decision provider
configured.

## Endpoints and presets

| Preset id | Base URL | Path | Model | Key |
| --- | --- | --- | --- | --- |
| `typesafe-jev` | `https://api.typesafe.ai` | `/v1/systemone` | `jev-latest` | TypeSafe key, Bearer |
| `openrouter-systemone` | `https://openrouter.ai/api` | `/v1/systemone` | `jev-latest` | OpenRouter key, Bearer |
| `custom-systemone` | `http://127.0.0.1:8000` (editable) | `/v1/systemone` | `jev-latest` (editable) | optional |

- TypeSafe direct: `POST https://api.typesafe.ai/v1/systemone` with
  `Authorization: Bearer <token>`. `jev-latest` is the SDK default alias; at
  verification time it pointed to `jev-1.14.0` (`jev-preview` pointed to
  `jev-1.16.0`). Aliases move — pin a versioned model id if thresholds are
  tuned against a specific release. The response `model` field names the
  version that answered.
- OpenRouter: the System One API lives under base URL
  `https://openrouter.ai/api` (the TypeSafe SDK appends `/v1/systemone`, so
  requests go to `https://openrouter.ai/api/v1/systemone`), authenticated
  with an OpenRouter key as Bearer. Bare model ids are mapped onto
  OpenRouter's namespace: `jev-latest` routes as `~typesafe/jev-latest`,
  `jev-1.13` as `typesafe/jev-1.13`; ids already carrying an author prefix
  (e.g. `typesafe/jev-1.13`) are used as-is. OpenRouter implements TypeSafe's
  request/response shapes and additionally returns `id`, `provider`, and
  `usage.cost`, which our client strips.

## Request shape

```json
{
  "model": "jev-latest",
  "state": "content to evaluate: string | object | array",
  "questions": {
    "question-id": { "type": "noul|choice|score", "instructions": "...", "criteria": "..." }
  }
}
```

Question ids are chosen by the caller; answers come back under the same ids.
Question types (`criteria` differs per type):

- **noul** — yes/no. `criteria` is optional and, when present, is an object
  `{ "true": ..., "false": ... }` describing what counts as yes/no.
- **choice** — pick one option. `criteria` is a map of option name to
  description; a `null` description means the option name is
  self-explanatory. Up to 255 options.
- **score** — position on an ordered rubric. `criteria` is an ordered array
  of level descriptions (at least 2, at most 10); a level's number is its
  index, starting at 0.

`instructions` and criteria entries also accept structured JSON
(object/array) on the wire; Manimize sends plain strings.

## Response shape

```json
{
  "model": "jev-1.14.0",
  "answers": {
    "billing": { "type": "noul", "noul": 0.98 }
  },
  "usage": { "input_tokens": 120, "output_tokens": 12 }
}
```

Answer fields by type (each answer's `type` matches its question):

- **noul**: `{ type, noul }` — probability the answer is yes, 0..1. No
  separate `confidence`; the value itself carries certainty (0.5 = unsure).
- **choice**: `{ type, choice, probabilities, confidence }` — `choice` is
  the highest-probability option, `probabilities` is the full distribution
  over options (sums to 1), `confidence` is 0..1 from how peaked the
  distribution is.
- **score**: `{ type, score, legend, probabilities, confidence }` — `score`
  is the probability-weighted mean level and can fall between levels;
  `probabilities` is an **object keyed by level number as a string**
  (sums to 1); `legend` maps level numbers back to their descriptions.
  Normalize with `score / (levels - 1)` to get 0..1.
- **usage**: `{ input_tokens, output_tokens }`, both required integers on
  TypeSafe direct. OpenRouter adds `cost` (USD); a compatible server may
  add `reasoning_tokens`. Both are optional on the wire.

## Contract translations in `packages/llm/src/decision/wire.ts`

Our binding contract (`packages/llm/src/types.ts`) differs from the wire in
two places; the client translates and validates with zod:

1. Noul `criteria` is `string | null` in the contract but
   `{ true, false }` on the wire. A non-null contract string is sent as
   `{ "true": <string> }` (it describes the yes case); `null` omits
   `criteria`.
2. Score `probabilities` is `readonly number[]` in the contract but a
   level-keyed object (plus `legend`) on the wire. The client converts the
   object to an ordered array and drops `legend`. Array-form probabilities
   from compatible custom servers (e.g. local mocks) are also accepted.

Tolerances for compatible custom servers: missing `model` falls back to the
configured model, missing/partial `usage` maps to `null` fields in the
extended `TokenUsage` (`{inputTokens, outputTokens, costUsd,
reasoningTokens}`; `costUsd` only from provider-reported `usage.cost`,
never a price table), and unknown fields are stripped. Every
`DecisionLogEntry` carries `usage: TokenUsage | null` — the billed call's
usage for Jev answers (including answered-but-distrusted fallbacks), null
for heuristic fallbacks and failed/unconfigured calls. Log entries
persisted before this field existed have no `usage` key; the UI parser
must default those to `usage: null`. Everything else is strict: answer type must
match the question, choice must be one of the criteria options, probability
distributions must cover exactly the options/levels and sum to 1 (±0.05 for
rounding), and all probabilities/confidences must be within 0..1. Violations
raise `LlmError("bad_response")`; HTTP failures raise `LlmError("http")`
with the status; errors never echo the key, headers, or response body.

## Decision points (`packages/llm/src/decision/points.ts`)

Each point takes a `DecisionCall` (`port`, `provider`, `apiKey`, `fetchFn`;
port/provider may be `null`) plus context, and returns `{ decision, log }`.
None throws: unconfigured provider, timeout
(`GENERATION_LIMITS.decisionTimeoutMs`), provider error, low confidence, or
unusable answers all resolve to the deterministic fallback, logged with
`source: "fallback"` (Jev answers log `source: "jev"` with probabilities and
latency). Thresholds live in `packages/llm/src/config.ts`
(`DECISION_THRESHOLDS`).

| Point | Question | Decision | Fallback |
| --- | --- | --- | --- |
| `guardInjection` | noul "unsafe/injection?" | refuse when noul ≥ `injectionRefuse` (0.85) | regex refusing only blatant key/system-prompt extraction |
| `routeIntent` | choice new-scene/patch-edit/explain-only/clarify | Jev choice when confidence ≥ `intentMinConfidence` (0.55) | keyword/verb heuristic using `hasScene` |
| `rankTemplates` | choice over candidate template ids | top template; `isHint` when probability ≥ `templateHintMinProbability` (0.35) | keyword-overlap ranking over id/title/description |
| `triageRepair` | choice repair/regenerate/ask-user | Jev choice | always `repair` (pipeline FSM caps attempts) |
| `qualityGate` | two scores: matches-prompt, legibility (4 levels each) | `auto-repair` when min normalized score < `qualityAutoRepairBelow` (0.45), else `accept` | `accept` |

Limits: text only (no image/Box questions, no `assets`); one question per
point except quality gate's two scores in a single request; log summaries
never contain prompt text.

## Sources (official docs, accessed 2026-12-19)

- TypeSafe API reference, System One endpoint:
  https://docs.typesafe.ai/api/system-one
- TypeSafe primitives overview: https://docs.typesafe.ai/primitives
- TypeSafe Choice: https://docs.typesafe.ai/primitives/choice
- TypeSafe Score: https://docs.typesafe.ai/primitives/score
- TypeSafe Noul: https://docs.typesafe.ai/primitives/noul
- TypeSafe structured criteria: https://docs.typesafe.ai/primitives/advanced
- TypeSafe confidence: https://docs.typesafe.ai/confidence
- TypeSafe models and aliases: https://docs.typesafe.ai/models
- OpenRouter TypeSafe SDK guide (base URL, auth, model-id mapping, extra
  response fields): https://openrouter.ai/docs/guides/community/typesafe-sdk
- OpenRouter SystemOne SDK reference:
  https://openrouter.ai/docs/client-sdks/typescript/sdks/systemone/README
