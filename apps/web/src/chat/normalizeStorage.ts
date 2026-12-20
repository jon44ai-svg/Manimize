import { artifactFromScene } from "@manimize/ir";
import type { DecisionProviderConfig, ProviderConfig } from "@manimize/llm";
import { defaultCustomProvider, defaultDecisionProvider } from "./config";
import { asDecisionProvider, asProvider } from "./normalizeProviders";

export { asDecisionProvider, asProvider } from "./normalizeProviders";
import {
  asArtifact,
  asDecisionLog,
  asNumber,
  asPythonRun,
  asScene,
  asString,
  asUsage,
  isRecord,
} from "./normalize";
import type {
  ChatMessageView,
  ProjectSnapshot,
  SettingsView,
  TurnOutcome,
  TurnStatusView,
} from "./types";

/** Normalization for settings/project shapes coming back from storage. */

export function normalizeSettings(value: unknown): SettingsView | null {
  if (!isRecord(value)) return null;
  const provider = asProvider(value["provider"]);
  if (provider === null) return null;
  return {
    customUserPrompt:
      typeof value["customUserPrompt"] === "string" ? value["customUserPrompt"] : "",
    provider,
    decisionEnabled: value["decisionEnabled"] === true,
    decisionProvider: asDecisionProvider(value["decisionProvider"]) ?? defaultDecisionProvider(),
    rememberKey: value["rememberKey"] === true,
  };
}

const TURN_OUTCOMES: readonly TurnOutcome[] = [
  "scene",
  "patch",
  "artifact",
  "artifact-patch",
  "explain",
  "clarify",
  "python",
  "failed",
  "cancelled",
  "unknown",
];

function asTurn(value: unknown): TurnStatusView | null {
  if (!isRecord(value)) return null;
  const outcome = TURN_OUTCOMES.find((candidate) => candidate === value["outcome"]);
  const providerLabel = asString(value["providerLabel"]);
  if (outcome === undefined || providerLabel === null) return null;
  const detail: string[] = [];
  if (Array.isArray(value["detail"])) {
    for (const line of value["detail"]) {
      if (typeof line === "string") detail.push(line);
    }
  }
  return {
    outcome,
    attempts: asNumber(value["attempts"]),
    elapsedMs: asNumber(value["elapsedMs"]),
    providerLabel,
    detail,
  };
}

function asMessages(value: unknown): readonly ChatMessageView[] {
  if (!Array.isArray(value)) return [];
  const messages: ChatMessageView[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const role = asString(item["role"]);
    const text = asString(item["text"]) ?? asString(item["content"]);
    if (text === null || (role !== "user" && role !== "assistant" && role !== "system")) continue;
    messages.push({
      id: asString(item["id"]) ?? `msg-${messages.length}`,
      role,
      text,
      at: asString(item["at"]) ?? new Date().toISOString(),
      usage: asUsage(item["usage"]),
      scene: asScene(item["scene"]),
      artifact: asArtifact(item["artifact"]),
      python: asPythonRun(item["python"]),
      turn: asTurn(item["turn"]),
    });
  }
  return messages;
}

export function normalizeProject(value: unknown): ProjectSnapshot | null {
  if (!isRecord(value)) return null;
  const scene = asScene(value["scene"]);
  if (scene === null) return null;
  const exportedAt = asString(value["exportedAt"]) ?? new Date().toISOString();
  return {
    version: 1,
    exportedAt,
    messages: asMessages(value["messages"]),
    scene,
    // Older exports carry only a scene: migrate to a one-diagram artifact.
    artifact: asArtifact(value["artifact"]) ?? artifactFromScene(scene, { at: exportedAt }),
    decisionLog: asDecisionLog(value["decisionLog"]),
    provider: asProvider(value["provider"]) ?? defaultCustomProvider(),
    decisionProvider: asDecisionProvider(value["decisionProvider"]),
  };
}
