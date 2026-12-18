import type { DecisionAnswer } from "../types.js";
import type { Intent } from "./fallbacks.js";
import type { Interpreted } from "./run.js";

/** Shared vocabulary for the five decision points (see points.ts). */

export const INTENTS: readonly Intent[] = ["new-scene", "patch-edit", "explain-only", "clarify"];
export type RepairAction = "repair" | "regenerate" | "ask-user";
export const REPAIR_ACTIONS: readonly RepairAction[] = ["repair", "regenerate", "ask-user"];

export interface TemplateRanking {
  readonly templateId: string | null;
  readonly probability: number;
  readonly isHint: boolean;
}
export interface QualityDecision {
  readonly action: "accept" | "auto-repair";
  readonly normalizedScore: number | null;
}
export interface InjectionDecision {
  readonly action: "allow" | "refuse";
  readonly probability: number | null;
}

export const MATCHES_LEVELS: readonly string[] = [
  "Scene does not show what the prompt asked for",
  "Scene partially matches the prompt, major elements missing or wrong",
  "Scene mostly matches the prompt, minor gaps",
  "Scene fully matches the prompt",
];
export const LEGIBILITY_LEVELS: readonly string[] = [
  "Labels/elements overlap or are unreadable",
  "Hard to read; cluttered or poorly scaled",
  "Readable with minor clutter",
  "Clean, well-spaced, easy to read",
];

export interface RepairContext {
  readonly prompt: string;
  readonly errorSummary: string;
  readonly attempt: number;
  readonly maxAttempts: number;
  readonly sceneSummary: string | null;
}

export function levelProbabilities(
  prefix: string,
  values: readonly number[],
): Record<string, number> {
  const probabilities: Record<string, number> = {};
  values.forEach((value, level) => {
    probabilities[`${prefix}:${level}`] = value;
  });
  return probabilities;
}

export type ChoiceAnswer = Extract<DecisionAnswer, { type: "choice" }>;

export function choiceAnswer(
  answers: Readonly<Record<string, DecisionAnswer>>,
  name: string,
): ChoiceAnswer | null {
  const answer = answers[name];
  return answer !== undefined && answer.type === "choice" ? answer : null;
}

export function accepted<T>(
  decision: T,
  summary: string,
  probabilities: Readonly<Record<string, number>>,
): Interpreted<T> {
  return { kind: "accept", decision, summary, probabilities };
}

export function fellBack<T>(
  decision: T,
  summary: string,
  probabilities: Readonly<Record<string, number>>,
): Interpreted<T> {
  return { kind: "fallback", decision, summary, probabilities };
}
