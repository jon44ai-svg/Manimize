import { parseExpression, type Scene } from "@manimize/ir";
import {
  DECISION_THRESHOLDS,
  GENERATION_LIMITS,
  createDecisionClient,
  createDecisionHooks,
  createLlmClient,
  generateScene,
  type AutoFix,
  type BudgetStop,
  type DecisionLogEntry,
  type DecisionProviderConfig,
  type GenerationEvent,
  type ProviderConfig,
} from "@manimize/llm";
import { templates } from "@manimize/templates";
import { platformFetch } from "../platform/index";
import { createPythonSandboxPort } from "./pythonSandbox";
import { asUsage, normalizeEvent } from "./normalize";
import type { ChatMessageView, GenerationEventView, GenerationOutcomeView } from "./types";

/**
 * One generation turn through the real pipeline (coordinator wiring):
 * compatible-provider client + Jev decision hooks (fallbacks when the
 * decision model is disabled/unconfigured) + safe expression checker.
 */

/** Shared across turns so the client's learned structured-output mode
 * (degradation ladder, docs/PROVIDERS.md) survives between prompts.
 * Holds no keys — those travel per request. */
const sharedLlmClient = createLlmClient();

/** Shared M4 python port; the Pyodide worker/assets load lazily on the
 * first python turn only (pythonSandbox.ts). */
const sharedPythonSandbox = createPythonSandboxPort();

export interface GenerationRequest {
  readonly provider: ProviderConfig;
  readonly apiKey: string | null;
  readonly decisionEnabled: boolean;
  readonly decisionProvider: DecisionProviderConfig;
  readonly decisionApiKey: string | null;
  readonly prompt: string;
  readonly messages: readonly ChatMessageView[];
  readonly currentScene: Scene;
  readonly signal: AbortSignal;
  readonly onEvent: (event: GenerationEventView) => void;
}

function templateHintFromLog(log: readonly DecisionLogEntry[]): string | null {
  const ranking = log.find((entry) => entry.point === "template-ranking");
  if (ranking === undefined) return null;
  let bestId: string | null = null;
  let bestProbability = 0;
  for (const [id, probability] of Object.entries(ranking.probabilities)) {
    if (probability > bestProbability) {
      bestId = id;
      bestProbability = probability;
    }
  }
  return bestProbability >= DECISION_THRESHOLDS.templateHintMinProbability ? bestId : null;
}

/** Outcome view plus generation-reliability facts for the turn card. */
export interface GenerationOutcome extends GenerationOutcomeView {
  readonly autoFixes: readonly AutoFix[];
  readonly budgetStop: BudgetStop | null;
}

export async function runGeneration(request: GenerationRequest): Promise<GenerationOutcome> {
  const history = request.messages
    .filter((message) => message.role !== "system")
    .slice(-GENERATION_LIMITS.maxHistoryMessages)
    .map((message) => ({ role: message.role, content: message.text }));
  const decisionLog: DecisionLogEntry[] = [];
  const catalog = templates.map((template) => ({
    id: template.id,
    title: template.title,
    description: template.description,
    params: template.params,
    duration: template.duration,
  }));
  const result = await generateScene({
    llm: sharedLlmClient,
    provider: request.provider,
    apiKey: request.apiKey,
    fetchFn: platformFetch,
    prompt: request.prompt.slice(0, GENERATION_LIMITS.maxPromptChars),
    currentScene: request.currentScene,
    sliderValues: null,
    templateHint: null,
    templateCatalog: catalog,
    history,
    decisionHooks: createDecisionHooks({
      call: {
        port: request.decisionEnabled ? createDecisionClient() : null,
        provider: request.decisionEnabled ? request.decisionProvider : null,
        apiKey: request.decisionApiKey,
        fetchFn: platformFetch,
      },
      templates: catalog,
      currentScene: request.currentScene,
      prompt: request.prompt,
    }),
    expressionChecker: (expression) => parseExpression(expression).ok,
    pythonSandbox: sharedPythonSandbox,
    signal: request.signal,
    timeoutMs: null,
    onEvent: (event: GenerationEvent) => {
      if (event.type === "decision") decisionLog.push(event.entry);
      // normalize.ts predates these events; surface them as status text.
      if (event.type === "auto-fix") {
        const summary = event.fixes.map((fix) => fix.message).join("; ");
        request.onEvent({ type: "status", message: `Auto-fixed: ${summary}` });
        return;
      }
      if (event.type === "budget-stop") {
        request.onEvent({ type: "status", message: event.stop.message });
        return;
      }
      request.onEvent(normalizeEvent(event));
    },
  });
  if (result.kind === "cancelled") {
    throw new DOMException("Generation cancelled", "AbortError");
  }
  return {
    kind: result.kind,
    scene: result.scene,
    python: result.python,
    text: result.text,
    note: result.kind === "patch" ? result.text : null,
    rawText: result.rawLastOutput,
    // Boundary adaptation: local llm TokenUsage may lack cost/reasoning
    // until Stream H lands; asUsage fills them with explicit nulls.
    usage: asUsage(result.usage),
    attempts: result.attempts,
    issues: result.issues.map((issue) => `${issue.path}: ${issue.message}`),
    autoFixes: result.autoFixes,
    budgetStop: result.budgetStop,
    decisionLog,
    templateHint: templateHintFromLog(decisionLog),
  };
}
