import type { Scene } from "@manimize/ir";
import {
  GENERATION_LIMITS,
  createDecisionClient,
  createLlmClient,
  generateScene,
  type DecisionProviderConfig,
  type ProviderConfig,
} from "@manimize/llm";
import { platformFetch } from "../platform/index";
import { normalizeEvent, normalizeOutcome } from "./normalize";
import type { ChatMessageView, GenerationEventView, GenerationOutcomeView } from "./types";

/**
 * One generation turn through stream C's pipeline.
 *
 * Assumed generateScene shape (coordinator adapts if it drifts):
 *   generateScene({
 *     llm,              // LlmPort from createLlmClient()
 *     decision,         // DecisionPort from createDecisionClient() | null
 *     provider, apiKey, decisionProvider, decisionApiKey,
 *     prompt, history,  // history: { role, content }[], oldest first
 *     currentScene,     // Scene | null, for patch turns
 *     signal, fetchFn,  // fetchFn: platformFetch (FetchFn from types.ts)
 *     onEvent,          // (event: unknown) => void, normalized here
 *   }): Promise<unknown>  // normalized via normalizeOutcome
 * Events understood: status/message, text-delta/delta, partial-scene/scene,
 * decision/entry, usage — see normalizeEvent.
 */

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

export async function runGeneration(request: GenerationRequest): Promise<GenerationOutcomeView> {
  const history = request.messages
    .filter(
      (message): message is ChatMessageView & { readonly role: "user" | "assistant" } =>
        message.role !== "system",
    )
    .slice(-GENERATION_LIMITS.maxHistoryMessages)
    .map((message) => ({ role: message.role, content: message.text }));
  const result: unknown = await generateScene({
    llm: createLlmClient(),
    decision: request.decisionEnabled ? createDecisionClient() : null,
    provider: request.provider,
    apiKey: request.apiKey,
    decisionProvider: request.decisionEnabled ? request.decisionProvider : null,
    decisionApiKey: request.decisionEnabled ? request.decisionApiKey : null,
    prompt: request.prompt.slice(0, GENERATION_LIMITS.maxPromptChars),
    history,
    currentScene: request.currentScene,
    signal: request.signal,
    fetchFn: platformFetch,
    onEvent: (event: unknown) => request.onEvent(normalizeEvent(event)),
  });
  return normalizeOutcome(result);
}
