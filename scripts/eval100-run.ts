import { checkEvalAttempt } from "../apps/web/src/model-intel/evalScoring.js";
import type { EvalResultRecord, EvalTask } from "../apps/web/src/model-intel/evalTypes.js";
import { completeWithUsage, type CompletionWithUsage } from "./eval100-provider.js";
import type { ChatMessage, EvalProvider } from "./eval-provider.js";
import { EVAL_SYSTEM_PROMPT } from "./eval-system-prompt.js";
import { parseEnvelope } from "./eval-validate.js";
import { checkWave4Task } from "./eval-wave4-scoring.js";
import { sineSceneEnvelope } from "./mock-scenes.js";

export interface RunTaskConfig {
  readonly provider: EvalProvider;
  readonly providerId: string;
  readonly timeoutMs: number;
}

const SYSTEM_PROMPT = EVAL_SYSTEM_PROMPT;
const MAX_REPAIRS = 2;

function taskMessages(task: EvalTask): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: "system", content: SYSTEM_PROMPT }];
  if (task.withSceneHistory) {
    messages.push({ role: "user", content: "Plot a sine wave" });
    messages.push({
      role: "assistant",
      content: JSON.stringify(sineSceneEnvelope("Sine plot (eval)")),
    });
  }
  messages.push({ role: "user", content: task.prompt });
  return messages;
}

function addUsage(total: CompletionWithUsage, next: CompletionWithUsage): CompletionWithUsage {
  const sum = (a: number | null, b: number | null): number | null =>
    a === null && b === null ? null : (a ?? 0) + (b ?? 0);
  return {
    text: next.text,
    inputTokens: sum(total.inputTokens, next.inputTokens),
    outputTokens: sum(total.outputTokens, next.outputTokens),
    costUsd: sum(total.costUsd, next.costUsd),
  };
}

export async function runTask(config: RunTaskConfig, task: EvalTask): Promise<EvalResultRecord> {
  const start = performance.now();
  const messages = taskMessages(task);
  let usage: CompletionWithUsage = {
    text: "",
    inputTokens: null,
    outputTokens: null,
    costUsd: null,
  };
  let problems: readonly string[] = ["not run"];
  let repairs = 0;
  try {
    for (let attempt = 0; attempt <= MAX_REPAIRS; attempt += 1) {
      const result = await completeWithUsage(config.provider, messages, config.timeoutMs);
      usage = addUsage(usage, result);
      const envelope = parseEnvelope(result.text);
      const kind =
        envelope !== null && typeof envelope["kind"] === "string" ? envelope["kind"] : null;
      const envelopeText = JSON.stringify(envelope ?? result.text);
      problems = [
        ...checkEvalAttempt(task, kind, envelopeText),
        ...checkWave4Task(task.id, envelopeText),
      ];
      if (problems.length === 0) break;
      if (attempt === MAX_REPAIRS) break;
      repairs += 1;
      messages.push({ role: "assistant", content: result.text });
      messages.push({
        role: "user",
        content: `Repair: previous output had validation errors (${problems.join("; ")}). Reply with the corrected JSON envelope only.`,
      });
    }
  } catch (error) {
    problems = [error instanceof Error ? error.message : String(error)];
  }
  return {
    taskId: task.id,
    category: task.category,
    providerId: config.providerId,
    model: config.provider.model,
    validFirstTry: problems.length === 0 && repairs === 0,
    success: problems.length === 0,
    repairs,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    costUsd: usage.costUsd,
    wallMs: Math.round(performance.now() - start),
    detail: problems.length === 0 ? "valid" : problems.join("; "),
    at: new Date().toISOString(),
  };
}
