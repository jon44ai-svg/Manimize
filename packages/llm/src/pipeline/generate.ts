import type { Scene } from "@manimize/ir";
import { GENERATION_LIMITS } from "../config.js";
import type { ValidationIssue } from "./envelope.js";
import type { ChatMessage } from "../types.js";
import { callModel, type RunState } from "./generate-call.js";
import { finishFromError, resultFromEnvelope, type ResultCore } from "./generate-result.js";
import { GenerationFsm, type GenerationFsmEvent } from "./fsm.js";
import { runQuality, runRepairTriage, type HookContext } from "./generate-hooks.js";
import type { GenerationInput, GenerationResult, PythonTurnInfo } from "./generation-types.js";
import { runPythonEnvelope } from "./generate-python.js";
import { prepareGeneration } from "./generate-setup.js";
import { buildRepairTurn } from "./prompt.js";
import { validateRawOutput } from "./validate-output.js";

/**
 * Generation orchestrator: guard -> route -> generate -> validate ->
 * (repair loop) -> quality -> done. Never throws; every outcome is a
 * GenerationResult, mirrored by status/delta/partial-scene/decision/usage
 * events and exactly one terminal done|error event.
 */

export async function generateScene(input: GenerationInput): Promise<GenerationResult> {
  const fsm = new GenerationFsm();
  const run: RunState = {
    attempts: 0,
    usage: { inputTokens: null, outputTokens: null, costUsd: null, reasoningTokens: null },
    rawLastOutput: null,
    issues: [],
  };
  const send = (event: GenerationFsmEvent): void => {
    input.onEvent({ type: "status", state: fsm.send(event) });
  };
  const finish = (partial: ResultCore): GenerationResult => {
    const result: GenerationResult = {
      ...partial,
      usage: run.usage,
      attempts: run.attempts,
      rawLastOutput: run.rawLastOutput,
      issues: run.issues,
      state: fsm.state,
    };
    if (result.kind === "error" || result.kind === "cancelled") {
      input.onEvent({ type: "error", code: result.kind, message: result.text ?? result.kind });
    } else {
      input.onEvent({ type: "done", result });
    }
    return result;
  };
  const hooks: HookContext = {
    hooks: input.decisionHooks,
    signal: input.signal,
    onEvent: input.onEvent,
  };
  const validateOptions = {
    currentScene: input.currentScene,
    expressionChecker: input.expressionChecker,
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
    const baseMessages = prepared.baseMessages;
    let messages: ChatMessage[] = [...baseMessages];

    let qualityChecked = false;
    let lastPython: PythonTurnInfo | null = null;
    for (let repair = 0; repair <= GENERATION_LIMITS.maxRepairAttempts; repair += 1) {
      const attempt = run.attempts + 1;
      const text = await callModel(input, messages, attempt, run, validateOptions);
      send("output-received");
      const validated = validateRawOutput(text, validateOptions);
      // Python envelopes execute here; failures join the repair loop.
      let pythonScene: Scene | null = null;
      let pythonIssues: readonly ValidationIssue[] | null = null;
      if (validated.ok && validated.envelope.kind === "python") {
        const outcome = await runPythonEnvelope(
          input,
          validated.envelope.code,
          attempt,
          input.expressionChecker,
        );
        lastPython = outcome.info;
        if (outcome.ok) pythonScene = outcome.scene;
        else pythonIssues = outcome.issues;
      }
      if (!validated.ok || pythonIssues !== null) {
        run.issues = validated.ok ? (pythonIssues ?? []) : validated.issues;
        send("invalid");
        if (repair === GENERATION_LIMITS.maxRepairAttempts) break;
        const triage = await runRepairTriage(hooks, { issues: run.issues, attempt });
        if (triage.action === "give-up") break;
        messages =
          triage.action === "regenerate"
            ? [...baseMessages]
            : [
                ...messages,
                { role: "assistant", content: text },
                { role: "user", content: buildRepairTurn(run.issues) },
              ];
        send("repair");
        continue;
      }
      run.issues = [];
      send("valid");
      const envelope = validated.envelope;
      const scene =
        envelope.kind === "scene" || envelope.kind === "patch" ? envelope.scene : pythonScene;
      if (scene !== null && !qualityChecked && repair < GENERATION_LIMITS.maxRepairAttempts) {
        qualityChecked = true;
        const feedback = await runQuality(hooks, { scene, prompt: input.prompt });
        if (feedback !== null) {
          send("quality-repair");
          messages = [
            ...messages,
            { role: "assistant", content: text },
            {
              role: "user",
              content: `Quality feedback: ${feedback}\nReply with one improved envelope JSON object only (a full scene envelope).`,
            },
          ];
          send("repair");
          continue;
        }
      }
      send("quality-passed");
      return finish(resultFromEnvelope(envelope, pythonScene, lastPython));
    }
    send("give-up");
    return finish({
      kind: "error",
      scene: null,
      python: lastPython,
      text: `model output still invalid after ${run.attempts} attempts: ${run.issues.map((entry) => `${entry.path}: ${entry.message}`).join("; ")}`,
      ops: null,
    });
  } catch (error) {
    return finishFromError(error, input, fsm, send, finish);
  }
}
