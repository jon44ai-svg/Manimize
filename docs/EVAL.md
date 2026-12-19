# Eval: 20-prompt generation + decision harness

`scripts/eval.ts` runs the fixed eval catalog against a provider:
**20 generation prompts** (`scripts/eval-cases.ts` — scene / patch /
explain / clarify envelopes, checked for kind, keywords and structural
validity, with one repair turn on failure) plus **8 decision cases**
(`scripts/eval-decision-cases.ts` — intent, injection, template and
quality questions for the optional decision port). Expectations are
deliberately loose for real models; the mock run is the deterministic
regression gate for the harness itself.

## Mock run (no key, no cost)

```sh
bun run eval:mock        # = bun scripts/eval.ts --mock
```

Spins up the local mock LLM (`scripts/mock-llm.ts`) and runs all
28 cases against it. Expected: `28/28 passed`, exit 0. Run this first:
if the mock run fails, the harness or catalog is broken — a live run
would only burn tokens proving it.

## Live-key run

Keys come from the environment only, are never printed, and must never
be committed or pasted into chat/docs. A full run is 20 generation
calls (plus up to one repair call per failing case) and, when a
decision provider is configured, 8 decision calls — budget tokens
accordingly and prefer `--only` while iterating.

OpenAI-compatible provider (also the shape most gateways expose):

```sh
MANIMIZE_EVAL_BASE_URL=https://api.openai.com/v1 \
MANIMIZE_EVAL_MODEL=<model-id> \
MANIMIZE_EVAL_API_KEY=<your-key> \
  bun run eval
```

Anthropic Messages protocol: same variables, plus
`MANIMIZE_EVAL_PROTOCOL=anthropic-messages` and the provider's
Anthropic-compatible base URL. Any other `MANIMIZE_EVAL_PROTOCOL`
value falls back to `openai-chat`.

Local/no-auth providers (e.g. a local gateway): set base URL and model,
omit `MANIMIZE_EVAL_API_KEY`.

### Decision cases (optional)

Decision cases only run when a decision provider is configured;
otherwise each reports `PASS … skipped (no decision provider
configured)` — **a 28/28 without these variables means 20/20 generation
plus 8 skips, not 28 live passes.** Check the per-case lines, not just
the total.

```sh
MANIMIZE_EVAL_DECISION_BASE_URL=<decision-base-url> \
MANIMIZE_EVAL_DECISION_MODEL=<decision-model-id> \
MANIMIZE_EVAL_DECISION_API_KEY=<your-key> \
MANIMIZE_EVAL_DECISION_PATH=/v1/systemone \
  bun run eval   # plus the generation variables above
```

`MANIMIZE_EVAL_DECISION_PATH` defaults to `/v1/systemone`.

## Options

| Knob | Effect |
| --- | --- |
| `--only <substring>` | Run only cases whose id contains the substring (e.g. `--only pendulum`, `--only intent-`). |
| `--json` | Machine-readable `{results, passed, failed}` instead of PASS/FAIL lines. |
| `MANIMIZE_EVAL_TIMEOUT_MS` | Per-call timeout; default `60000`. |
| `MANIMIZE_EVAL_MODEL` | Defaults to `mock-1` — always set it for a live run. |

Exit codes: `0` all run cases passed, `1` at least one case failed,
`2` bad configuration (e.g. no base URL and no `--mock`).

## Reading results

Each line is `PASS|FAIL <case-id> (<ms>ms) <detail>`. Generation
details say `valid envelope`, `valid envelope after repair` (the model
needed its one repair turn — counts as a pass, worth noting when
comparing models), or the validation problems found. Record live runs
(model, date, pass count, repairs, skips) in the project decision log
rather than here; this file is the runbook, not the results archive.
