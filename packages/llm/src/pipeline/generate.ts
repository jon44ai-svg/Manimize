import type { Scene } from "@manimize/ir";
import { GENERATION_LIMITS } from "../config.js";
import type { ValidateOptions, ValidationIssue } from "./envelope.js";
import { callModel, requestTimeoutFor } from "./generate-call.js";
import { finishFromError, resultFromEnvelope } from "./generate-result.js";
import { createGenerationRun } from "./generate-run.js";
import { GenerationFsm } from "./fsm.js";
import { runQuality, type HookContext } from "./generate-hooks.js";
import type { GenerationInput, GenerationResult, PythonTurnInfo } from "./generation-types.js";
import { runPythonEnvelope } from "./generate-python.js";
import { prepareGeneration } from "./generate-setup.js";
import { isObject } from "./json-value.js";
import { initialCall, repairCall, type NextCall } from "./generate-next.js";
import { decideNextAfterInvalid } from "./generate-repair-decision.js";
import { buildQualityRepair } from "./repair-prompt.js";
import { DEFAULT_TURN_BUDGET, TurnBudget } from "./turn-budget.js";
import { validateRawOutput } from "./validate-output.js";

/**
 * Generation orchestrator: guard -> route -> generate -> validate ->
 * (compact repair loop under a whole-turn budget) -> quality -> done.
 * Deterministic pre-repair runs inside validation; LLM repairs send only
 * errors + failing fragment + id lists, never the whole prompt again.
 * Never throws; every outcome is a GenerationResult with exactly one
 * terminal done|error event, and is recorded for model reliability.
 */

export async function generateScene(input: GenerationInput): Promise<GenerationResult> {
  const fsm = new GenerationFsm();
  const budget = new TurnBudget(input.budget ?? DEFAULT_TURN_BUDGET);
  const { run, send, finish } = createGenerationRun(input, fsm);
  const hooks: HookContext = {
    hooks: input.decisionHooks,
    signal: input.signal,
    onEvent: input.onEvent,
  };
  try {
    const prepared = await prepareGeneration(input, hooks, send);
    if (!prepared.ok) {
      return finish({
        kind: "error",
        scene: null,
        python: null,
        text: prepared.refusal,
        ops: null,
      });
    }
    let next: NextCall = initialCall(input.provider, prepared.baseMessages);
    let qualityChecked = false;
    let lastPython: PythonTurnInfo | null = null;
    for (let repair = 0; repair <= GENERATION_LIMITS.maxRepairAttempts; repair += 1) {
      const attempt = run.attempts + 1;
      const validateOptions: ValidateOptions = {
        currentScene: input.currentScene,
        expressionChecker: input.expressionChecker,
        repairBaseScene: next.repairBaseScene,
      };
      const outcome = await callModel(
        input,
        {
          messages: next.messages,
          attempt,
          sendSchema: next.sendSchema,
          maxOutputTokens: next.maxOutputTokens,
          reasoning: next.reasoning,
          timeoutMs: requestTimeoutFor(input, budget.remainingMs()),
        },
        run,
        validateOptions,
      );
      send("output-received");
      const validated = validateRawOutput(outcome.text, validateOptions);
      if (validated.autoFixes.length > 0) {
        run.autoFixes.push(...validated.autoFixes);
        input.onEvent({ type: "auto-fix", fixes: validated.autoFixes, attempt });
      }
      let pythonScene: Scene | null = null;
      let pythonIssues: readonly ValidationIssue[] | null = null;
      if (validated.ok && validated.envelope.kind === "python") {
        const python = await runPythonEnvelope(
          input,
          validated.envelope.code,
          attempt,
          input.expressionChecker,
        );
        lastPython = python.info;
        if (python.ok) pythonScene = python.scene;
        else pythonIssues = python.issues;
      }
      if (!validated.ok || pythonIssues !== null) {
        run.issues = validated.ok ? (pythonIssues ?? []) : validated.issues;
        send("invalid");
        if (repair === GENERATION_LIMITS.maxRepairAttempts) break;
        const decided = await decideNextAfterInvalid({
          input,
          hooks,
          budget,
          run,
          attempt,
          rawText: outcome.text,
          finishReason: outcome.finishReason,
          previous: next,
          baseMessages: prepared.baseMessages,
        });
        if (decided === null) break;
        next = decided;
        send("repair");
        continue;
      }
      run.issues = [];
      budget.recordValidAttempt();
      send("valid");
      const envelope = validated.envelope;
      const scene =
        envelope.kind === "scene" || envelope.kind === "patch" ? envelope.scene : pythonScene;
      if (scene !== null && !qualityChecked && repair < GENERATION_LIMITS.maxRepairAttempts) {
        qualityChecked = true;
        const feedback = await runQuality(hooks, { scene, prompt: input.prompt });
        if (feedback !== null && budget.checkBeforeRepair(run.usage) === null) {
          send("quality-repair");
          const sceneDoc: unknown = structuredClone(scene);
          next = isObject(sceneDoc)
            ? repairCall(
                buildQualityRepair({ scene: sceneDoc, feedback, prompt: input.prompt }),
                next,
              )
            : initialCall(input.provider, prepared.baseMessages);
          send("repair");
          continue;
        }
      }
      send("quality-passed");
      return finish(resultFromEnvelope(envelope, pythonScene, lastPython));
    }
    send("give-up");
    const stop = run.budgetStop;
    const detail = run.issues.map((entry) => `${entry.path}: ${entry.message}`).join("; ");
    const text =
      stop === null
        ? `model output still invalid after ${run.attempts} attempts: ${detail}`
        : `${stop.message}. Last issues: ${detail}. Suggested: ${stop.suggestedActions.join("; ")}.`;
    return finish({ kind: "error", scene: null, python: lastPython, text, ops: null });
  } catch (error) {
    return finishFromError(error, input, fsm, send, (partial) => finish(partial, error));
  }
}
