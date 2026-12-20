import { parseExpression, type Artifact, type Scene } from "@manimize/ir";
import {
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
import {
  buildOpenRouterRouting,
  isOpenRouterProvider,
  loadRoutingSettings,
} from "../model-intel/index";
import { recordTurnOutcome, templateHintFromLog } from "./turnOutcomeRecord";
import { platformFetch } from "../platform/index";
import { createPythonSandboxPort } from "./pythonSandbox";
import { asUsage, normalizeEvent } from "./normalize";
import type { ChatMessageView, GenerationEventView, GenerationOutcomeView } from "./types";

const sharedLlmClient = createLlmClient();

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
  /** Current artifact (prompt layer 3 + artifact-patch target). */
  readonly currentArtifact?: Artifact | null;
  /** Global custom user prompt (prompt layer 2). */
  readonly customUserPrompt?: string | null;
  readonly signal: AbortSignal;
  readonly onEvent: (event: GenerationEventView) => void;
}

export interface GenerationOutcome extends GenerationOutcomeView {
  readonly autoFixes: readonly AutoFix[];
  readonly budgetStop: BudgetStop | null;
  readonly servedBy: string | null;
}

export async function runGeneration(request: GenerationRequest): Promise<GenerationOutcome> {
  const history = request.messages
    .filter((message) => message.role !== "system")
    .slice(-GENERATION_LIMITS.maxHistoryMessages)
    .map((message) => ({ role: message.role, content: message.text }));
  const decisionLog: DecisionLogEntry[] = [];
  const startedAtMs = Date.now();
  const provider = isOpenRouterProvider(request.provider)
    ? { ...request.provider, openRouterRouting: buildOpenRouterRouting(loadRoutingSettings()) }
    : request.provider;
  const catalog = templates.map((template) => ({
    id: template.id,
    title: template.title,
    description: template.description,
    params: template.params,
    duration: template.duration,
  }));
  const result = await generateScene({
    llm: sharedLlmClient,
    provider,
    apiKey: request.apiKey,
    fetchFn: platformFetch,
    prompt: request.prompt.slice(0, GENERATION_LIMITS.maxPromptChars),
    currentScene: request.currentScene,
    currentArtifact: request.currentArtifact ?? null,
    customUserPrompt: request.customUserPrompt ?? null,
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
  const elapsedMs = Date.now() - startedAtMs;
  const usage = asUsage(result.usage) ?? {
    inputTokens: null,
    outputTokens: null,
    costUsd: null,
    reasoningTokens: null,
  };
  recordTurnOutcome({
    result,
    providerId: request.provider.id,
    providerName: request.provider.name,
    model: request.provider.model,
    usage,
    elapsedMs,
    decisionLog,
  });
  return {
    kind: result.kind,
    scene: result.scene,
    artifact: result.artifact,
    python: result.python,
    text: result.text,
    note:
      result.kind === "patch" || result.kind === "artifact" || result.kind === "artifact-patch"
        ? result.text
        : null,
    rawText: result.rawLastOutput,
    // Boundary adaptation: local llm TokenUsage may lack cost/reasoning
    // until Stream H lands; asUsage fills them with explicit nulls.
    usage,
    attempts: result.attempts,
    issues: result.issues.map((issue) => `${issue.path}: ${issue.message}`),
    autoFixes: result.autoFixes,
    budgetStop: result.budgetStop,
    servedBy: result.servedBy ?? null,
    decisionLog,
    templateHint: templateHintFromLog(decisionLog),
  };
}
