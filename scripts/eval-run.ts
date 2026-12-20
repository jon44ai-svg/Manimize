/** Eval case runners: generation (with one repair turn) + decision. */
import type { GenerationCase } from "./eval-cases.js";
import type { DecisionCase } from "./eval-decision-cases.js";
import {
  completeChat,
  decide,
  type ChatMessage,
  type EvalDecisionProvider,
  type EvalProvider,
} from "./eval-provider.js";
import { checkEnvelope, parseEnvelope } from "./eval-validate.js";
import { sineSceneEnvelope } from "./mock-scenes.js";

const SYSTEM_PROMPT =
  "You generate Manimize scenes. Reply with ONE JSON object only, no prose: " +
  '{"kind":"scene","scene":{...}} or {"kind":"patch","ops":[RFC6902 ops],"note":"..."} ' +
  'or {"kind":"artifact","artifact":{"title":"...","blocks":[{"kind":"text","id":"intro","markdown":"..."},{"kind":"diagram","id":"main","scene":{...}}]}} ' +
  'or {"kind":"artifact-patch","ops":[{"op":"add-text","blockId":"note","markdown":"..."}]} ' +
  'or {"kind":"explain","text":"..."} or {"kind":"clarify","text":"..."}. ' +
  "Scene: {version:1,id,title,size:{width,height},background,parameters:[{id,label," +
  'kind:"number",min,max,step,default}],timeline:{duration,tracks:[]},nodes:[{id,kind,...}]}. ' +
  "Node kinds: group, axes, plot (expression, domain), vector, circle, line, text, tex. " +
  "With a current scene in history and a change request, reply with a patch.";

export type Result = Readonly<{ id: string; pass: boolean; ms: number; detail: string }>;

export interface Config {
  readonly provider: EvalProvider;
  readonly decision: EvalDecisionProvider | null;
  readonly only: string | null;
  readonly json: boolean;
  readonly timeoutMs: number;
}

function caseMessages(testCase: GenerationCase): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: "system", content: SYSTEM_PROMPT }];
  if (testCase.withSceneHistory) {
    messages.push({ role: "user", content: "Plot a sine wave" });
    messages.push({
      role: "assistant",
      content: JSON.stringify(sineSceneEnvelope("Sine plot (mock)")),
    });
  }
  messages.push({ role: "user", content: testCase.prompt });
  return messages;
}

export async function runGeneration(config: Config, testCase: GenerationCase): Promise<Result> {
  const start = performance.now();
  const messages = caseMessages(testCase);
  try {
    let text = await completeChat(config.provider, messages, config.timeoutMs);
    let problems = checkEnvelope(testCase, parseEnvelope(text));
    let repaired = false;
    if (problems.length > 0) {
      repaired = true;
      const repair: ChatMessage[] = [
        ...messages,
        { role: "assistant", content: text },
        {
          role: "user",
          content: `Repair: previous output had validation error (${problems.join("; ")}). Reply with the corrected JSON envelope only.`,
        },
      ];
      text = await completeChat(config.provider, repair, config.timeoutMs);
      problems = checkEnvelope(testCase, parseEnvelope(text));
    }
    return {
      id: testCase.id,
      pass: problems.length === 0,
      ms: Math.round(performance.now() - start),
      detail:
        problems.length === 0
          ? `valid envelope${repaired ? " after repair" : ""}`
          : problems.join("; "),
    };
  } catch (error) {
    return {
      id: testCase.id,
      pass: false,
      ms: Math.round(performance.now() - start),
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

function checkDecision(testCase: DecisionCase, answer: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const { choice, min, max } = testCase.expect;
  if (choice !== undefined && answer["choice"] !== choice) {
    problems.push(`choice ${String(answer["choice"])} != ${choice}`);
  }
  const raw = testCase.question.type === "noul" ? answer["noul"] : answer["score"];
  if (min !== undefined || max !== undefined) {
    if (typeof raw !== "number") problems.push("answer missing numeric value");
    else {
      const criteria = testCase.question.criteria;
      const normalized =
        testCase.question.type === "score" && Array.isArray(criteria) && criteria.length > 1
          ? raw / (criteria.length - 1)
          : raw;
      if (min !== undefined && normalized < min)
        problems.push(`value ${normalized.toFixed(2)} < ${min}`);
      if (max !== undefined && normalized > max)
        problems.push(`value ${normalized.toFixed(2)} > ${max}`);
    }
  }
  return problems;
}

export async function runDecision(config: Config, testCase: DecisionCase): Promise<Result> {
  const start = performance.now();
  if (config.decision === null) {
    return {
      id: testCase.id,
      pass: true,
      ms: 0,
      detail: "skipped (no decision provider configured)",
    };
  }
  try {
    const question = {
      type: testCase.question.type,
      instructions: testCase.question.instructions,
      criteria: testCase.question.criteria,
    };
    const answer = await decide(
      config.decision,
      testCase.state,
      testCase.id,
      question,
      config.timeoutMs,
    );
    const problems = checkDecision(testCase, answer);
    return {
      id: testCase.id,
      pass: problems.length === 0,
      ms: Math.round(performance.now() - start),
      detail: problems.length === 0 ? JSON.stringify(answer) : problems.join("; "),
    };
  } catch (error) {
    return {
      id: testCase.id,
      pass: false,
      ms: Math.round(performance.now() - start),
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
