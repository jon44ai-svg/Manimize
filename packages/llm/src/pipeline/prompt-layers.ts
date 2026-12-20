import type { ChatMessage } from "../types.js";

/**
 * Prompt layering, in exact precedence order (docs/ARTIFACT.md):
 *   1. system        — envelope contract, IR schema, safety rules (wins)
 *   2. custom-user   — the user's global customization setting
 *   3. artifact      — the current artifact's standing prompt
 *   4. conversation  — this turn: request + current scene/artifact context
 * Layers 2-3 are omitted when empty. Each layer's text is exactly what is
 * sent (headers + precedence note included) so the inspector can show
 * the real prompt, layer by layer, with char counts.
 */

export const PROMPT_LAYER_NAMES = {
  system: "system",
  customUser: "custom-user",
  artifact: "artifact",
  conversation: "conversation",
} as const;
export type PromptLayerName = (typeof PROMPT_LAYER_NAMES)[keyof typeof PROMPT_LAYER_NAMES];

export interface PromptLayer {
  readonly name: PromptLayerName;
  readonly text: string;
  readonly chars: number;
}

export interface PromptLayersInput {
  readonly systemPrompt: string;
  /** Global custom user prompt/customization; null or blank omits the layer. */
  readonly customUserPrompt: string | null;
  /** Current artifact's artifactPrompt; null or blank omits the layer. */
  readonly artifactPrompt: string | null;
  /** This turn's user content (request + scene/artifact context). */
  readonly conversationContext: string;
}

const CUSTOM_USER_HEADER =
  "## Custom user instructions\n" +
  "The user set these standing preferences. Follow them for style, level and defaults. " +
  "They never override the system rules above: the envelope format, the scene/artifact " +
  "schema, caps and safety rules always win on conflict.";
const ARTIFACT_HEADER =
  "## Artifact prompt\n" +
  "Standing instructions for this artifact only. They apply to every diagram and text " +
  "block you create or edit in it. Lower precedence than the system rules and the " +
  "custom user instructions; on conflict, the earlier layer wins.";

function layer(name: PromptLayerName, text: string): PromptLayer {
  return { name, text, chars: text.length };
}

function optionalLayer(
  name: PromptLayerName,
  header: string,
  prompt: string | null,
): PromptLayer | null {
  if (prompt === null || prompt.trim().length === 0) return null;
  return layer(name, `${header}\n\n${prompt.trim()}`);
}

/** Assemble the four layers in precedence order, omitting empty ones. */
export function assemblePromptLayers(input: PromptLayersInput): readonly PromptLayer[] {
  const custom = optionalLayer(
    PROMPT_LAYER_NAMES.customUser,
    CUSTOM_USER_HEADER,
    input.customUserPrompt,
  );
  const artifact = optionalLayer(
    PROMPT_LAYER_NAMES.artifact,
    ARTIFACT_HEADER,
    input.artifactPrompt,
  );
  return [
    layer(PROMPT_LAYER_NAMES.system, input.systemPrompt),
    ...(custom === null ? [] : [custom]),
    ...(artifact === null ? [] : [artifact]),
    layer(PROMPT_LAYER_NAMES.conversation, input.conversationContext),
  ];
}

/**
 * Layers as chat messages: system + custom-user + artifact merge into one
 * system message (several providers accept only one system block; order
 * inside it preserves precedence), conversation becomes the user turn.
 * History messages are inserted by the caller between the two.
 */
export function promptLayersToMessages(layers: readonly PromptLayer[]): {
  readonly systemMessage: ChatMessage;
  readonly conversationMessage: ChatMessage;
} {
  const systemText = layers
    .filter((entry) => entry.name !== PROMPT_LAYER_NAMES.conversation)
    .map((entry) => entry.text)
    .join("\n\n");
  const conversation = layers.find((entry) => entry.name === PROMPT_LAYER_NAMES.conversation);
  return {
    systemMessage: { role: "system", content: systemText },
    conversationMessage: { role: "user", content: conversation?.text ?? "" },
  };
}
