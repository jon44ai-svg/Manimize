import { GENERATION_LIMITS } from "../config.js";
import type { ChatMessage } from "../types.js";
import type { GenerationFsmEvent } from "./fsm.js";
import { runGuard, runRoute, runTemplateHint, type HookContext } from "./generate-hooks.js";
import type { GenerationInput } from "./generation-types.js";
import { buildSystemPrompt, buildUserTurn } from "./prompt.js";
import { assemblePromptLayers, promptLayersToMessages } from "./prompt-layers.js";

/**
 * Pre-generation phase: prompt cap, injection guard, intent routing,
 * template hint, and base message assembly. Drives the FSM through
 * guarding/routing; a refusal short-circuits before any model call.
 */

export type PrepareResult =
  | { readonly ok: true; readonly baseMessages: readonly ChatMessage[] }
  | { readonly ok: false; readonly refusal: string };

export async function prepareGeneration(
  input: GenerationInput,
  hooks: HookContext,
  send: (event: GenerationFsmEvent) => void,
): Promise<PrepareResult> {
  send("start");
  if (input.prompt.length > GENERATION_LIMITS.maxPromptChars) {
    send("guard-denied");
    return {
      ok: false,
      refusal: `prompt is ${input.prompt.length} chars, over the cap of ${GENERATION_LIMITS.maxPromptChars}`,
    };
  }
  const refusal = await runGuard(hooks, input.prompt);
  if (refusal !== null) {
    send("guard-denied");
    return { ok: false, refusal };
  }
  send("guard-passed");
  const route = await runRoute(hooks, input.prompt, input.currentScene !== null);
  const hint = await runTemplateHint(hooks, input.prompt);
  const templateHint =
    hint !== null && hint.templateId !== null ? hint.templateId : input.templateHint;
  const currentArtifact = input.currentArtifact ?? null;
  const layers = assemblePromptLayers({
    systemPrompt: buildSystemPrompt(input.templateCatalog, input.pythonSandbox !== null),
    customUserPrompt: input.customUserPrompt ?? null,
    artifactPrompt: currentArtifact === null ? null : currentArtifact.artifactPrompt,
    conversationContext: buildUserTurn({
      prompt: input.prompt,
      currentScene: input.currentScene,
      currentArtifact,
      sliderValues: input.sliderValues,
      templateHint,
      intent: route === null ? null : route.intent,
    }),
  });
  const { systemMessage, conversationMessage } = promptLayersToMessages(layers);
  const baseMessages: ChatMessage[] = [
    systemMessage,
    ...trimmedHistory(input.history),
    conversationMessage,
  ];
  send("routed");
  return { ok: true, baseMessages };
}

/** Newest history within message/char caps; oldest dropped first. */
function trimmedHistory(history: readonly ChatMessage[]): ChatMessage[] {
  const kept: ChatMessage[] = [];
  let chars = 0;
  for (const message of [...history].reverse()) {
    if (kept.length >= GENERATION_LIMITS.maxHistoryMessages) break;
    if (chars + message.content.length > GENERATION_LIMITS.maxHistoryChars && kept.length > 0) {
      break;
    }
    kept.push(message);
    chars += message.content.length;
  }
  return kept.reverse();
}
