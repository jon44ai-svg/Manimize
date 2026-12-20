import { isLengthFinish } from "../providers/reasoning.js";
import type { ChatMessage } from "../types.js";
import type { RunState } from "./generate-call.js";
import { runRepairTriage, type HookContext } from "./generate-hooks.js";
import { initialCall, lengthEnlarged, repairCall, type NextCall } from "./generate-next.js";
import type { GenerationInput } from "./generation-types.js";
import { buildCompactRepair } from "./repair-prompt.js";
import type { TurnBudget } from "./turn-budget.js";

/**
 * What happens after one invalid attempt: budget/non-convergence stop,
 * repair triage (give-up / regenerate), or a compact repair call —
 * enlarged with reasoning excluded when the answer was truncated.
 * Returns the next call, or null when the loop must stop.
 */
export async function decideNextAfterInvalid(args: {
  readonly input: GenerationInput;
  readonly hooks: HookContext;
  readonly budget: TurnBudget;
  readonly run: RunState;
  readonly attempt: number;
  readonly rawText: string;
  readonly finishReason: string | null;
  readonly previous: NextCall;
  readonly baseMessages: readonly ChatMessage[];
}): Promise<NextCall | null> {
  const { input, budget, run } = args;
  run.budgetStop =
    budget.recordInvalidAttempt(run.issues, run.usage) ?? budget.checkBeforeRepair(run.usage);
  if (run.budgetStop !== null) {
    input.onEvent({ type: "budget-stop", stop: run.budgetStop });
    return null;
  }
  const triage = await runRepairTriage(args.hooks, { issues: run.issues, attempt: args.attempt });
  if (triage.action === "give-up") return null;
  if (triage.action === "regenerate") return initialCall(input.provider, args.baseMessages);
  const compact = buildCompactRepair({
    issues: run.issues,
    rawText: args.rawText,
    prompt: input.prompt,
    pythonEnabled: input.pythonSandbox !== null,
  });
  const next = repairCall(compact, args.previous);
  return isLengthFinish(args.finishReason) ? lengthEnlarged(next) : next;
}
