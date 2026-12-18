import type { DecisionLogEntry } from "@manimize/llm";
import type { ChatMessageView, ChatRole, GenerationOutcomeView } from "./types";

let messageCounter = 0;

export function makeMessage(role: ChatRole, text: string): ChatMessageView {
  messageCounter += 1;
  return {
    id: `msg-${Date.now()}-${messageCounter}`,
    role,
    text,
    at: new Date().toISOString(),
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
    const verb = outcome.kind === "patch" ? "Patched" : "Built";
    const base = `${verb} “${outcome.scene.title}”. Drag the sliders, or ask for a change.`;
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
