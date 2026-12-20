import type { Artifact, Scene } from "@manimize/ir";
import type { DecisionLogEntry } from "@manimize/llm";
import { CONVERSATION_TITLE_MAX_CHARS, NEW_CONVERSATION_TITLE } from "./config";
import type {
  ChatMessageView,
  ChatRole,
  GenerationOutcomeView,
  PythonRunView,
  TurnStatusView,
  UsageView,
} from "./types";

let messageCounter = 0;

export interface MessageExtras {
  readonly usage: UsageView | null;
  readonly scene: Scene | null;
  readonly artifact?: Artifact | null;
  readonly python: PythonRunView | null;
  readonly turn: TurnStatusView | null;
}

const NO_EXTRAS: MessageExtras = { usage: null, scene: null, python: null, turn: null };

export function makeMessage(
  role: ChatRole,
  text: string,
  extras: MessageExtras = NO_EXTRAS,
): ChatMessageView {
  messageCounter += 1;
  return {
    id: `msg-${Date.now()}-${messageCounter}`,
    role,
    text,
    at: new Date().toISOString(),
    usage: extras.usage,
    scene: extras.scene,
    artifact: extras.artifact ?? null,
    python: extras.python,
    turn: extras.turn,
  };
}

export function greetingMessage(isMock: boolean): ChatMessageView {
  return makeMessage(
    "assistant",
    isMock
      ? "Mock mode: prompts go to the local mock provider and decision endpoint. Describe a scene to build."
      : "Describe a math, physics, or CS scene and I will build it as interactive Manimize IR. " +
          "Bring your own API key in Settings — requests go directly from this device to your provider. " +
          "Follow-up prompts patch the current scene.",
  );
}

/** Assistant reply text for a finished turn; null means "show an error". */
export function assistantTextForOutcome(outcome: GenerationOutcomeView): string | null {
  if (outcome.scene !== null) {
    const verb =
      outcome.kind === "patch" || outcome.kind === "artifact-patch"
        ? "Patched"
        : outcome.kind === "python"
          ? "Built from Python"
          : "Built";
    const subject =
      outcome.artifact !== null
        ? `“${outcome.artifact.title}” (${outcome.artifact.blocks.length} blocks)`
        : `“${outcome.scene.title}”`;
    const base = `${verb} ${subject}. Drag the sliders, or ask for a change.`;
    return outcome.note === null ? base : `${outcome.note}\n${base}`;
  }
  return outcome.text ?? outcome.note;
}

/** Append new decision entries, dropping ids already streamed live. */
export function mergeDecisionLog(
  existing: readonly DecisionLogEntry[],
  incoming: readonly DecisionLogEntry[],
): readonly DecisionLogEntry[] {
  const known = new Set(existing.map((entry) => entry.id));
  const fresh = incoming.filter((entry) => !known.has(entry.id));
  return fresh.length === 0 ? existing : [...existing, ...fresh];
}

/**
 * Conversation list title: first user prompt (truncated), else the scene
 * title once a scene exists, else "New chat".
 */
export function conversationTitle(
  messages: readonly ChatMessageView[],
  scene: Scene | null,
): string {
  const firstPrompt = messages.find((message) => message.role === "user");
  if (firstPrompt !== undefined) {
    const flat = firstPrompt.text.replace(/\s+/g, " ").trim();
    if (flat.length > CONVERSATION_TITLE_MAX_CHARS) {
      return `${flat.slice(0, CONVERSATION_TITLE_MAX_CHARS - 1)}…`;
    }
    if (flat.length > 0) return flat;
  }
  if (scene !== null && scene.id !== "starter-scene") return scene.title;
  return NEW_CONVERSATION_TITLE;
}

/** True when the conversation has no user prompt yet (safe to reuse). */
export function isPristine(messages: readonly ChatMessageView[]): boolean {
  return messages.every((message) => message.role !== "user");
}
