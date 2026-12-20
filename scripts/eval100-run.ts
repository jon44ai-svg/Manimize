import { checkEvalAttempt } from "../apps/web/src/model-intel/evalScoring.js";
import type { EvalResultRecord, EvalTask } from "../apps/web/src/model-intel/evalTypes.js";
import { completeWithUsage, type CompletionWithUsage } from "./eval100-provider.js";
import type { ChatMessage, EvalProvider } from "./eval-provider.js";
import { parseEnvelope } from "./eval-validate.js";
import { sineSceneEnvelope } from "./mock-scenes.js";

export interface RunTaskConfig {
  readonly provider: EvalProvider;
  readonly providerId: string;
  readonly timeoutMs: number;
}

const SYSTEM_PROMPT =
  "You generate Manimize scenes. Reply with ONE JSON object only, no prose: " +
  '{"kind":"scene","scene":{...}} or {"kind":"patch","ops":[RFC6902 ops],"note":"..."} ' +
  'or {"kind":"artifact","artifact":{"title":"...","blocks":[{"kind":"text","id":"intro","markdown":"..."},{"kind":"diagram","id":"main","scene":{...}}]},"note":"..."} ' +
  'or {"kind":"artifact-patch","ops":[{"op":"add-text","blockId":"note","markdown":"..."},{"op":"add-diagram","blockId":"extra","scene":{...}},{"op":"edit-text","blockId":"intro","markdown":"..."},{"op":"move-block","blockId":"main","index":0},{"op":"set-artifact-prompt","artifactPrompt":"..."}],"note":"..."} ' +
  'or {"kind":"explain","text":"..."} or {"kind":"python","code":"...","note":"..."}. ' +
  "Multi-diagram requests (compare, stages, before/after) use artifact with text between diagrams; " +
  "edits to a named current artifact use artifact-patch. " +
  "Scene: {version:1,id,title,size:{width,height},background,parameters:[{id,label," +
  'kind:"number",min,max,step,default}],timeline:{duration,tracks:[]},nodes:[{id,kind,...}]}. ' +
  "Node kinds: group, axes, plot (expression, domain), vector, circle, line, text, tex. " +
  "With a current scene in history and a change request, reply with a patch.";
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
      problems = checkEvalAttempt(task, kind, JSON.stringify(envelope ?? result.text));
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
