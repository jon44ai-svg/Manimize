import { z } from "zod";
import type { DecisionAnswer, DecisionQuestion } from "../types.js";

/**
 * System-One wire shapes (docs/DECISIONS-API.md). Two contract/wire
 * translations live here: noul `criteria` is a plain string in our contract
 * but `{ true, false }` on the wire (a non-null string describes the true
 * case), and score `probabilities` is an object keyed by level number (plus
 * a `legend`) on the wire but an ordered array in our contract. Array-form
 * score probabilities from compatible custom servers are also accepted.
 * OpenRouter's extra usage.cost is kept (surfaced as costUsd); other
 * unknown fields (id/provider) are stripped.
 */

const PROBABILITY_SUM_TOLERANCE = 0.05;
const probability = z.number().min(0).max(1);
const answerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("noul"), noul: probability }),
  z.object({
    type: z.literal("choice"),
    choice: z.string().min(1),
    probabilities: z.record(z.string(), probability),
    confidence: probability,
  }),
  z.object({
    type: z.literal("score"),
    score: z.number().min(0),
    probabilities: z.union([z.array(probability), z.record(z.string(), probability)]),
    confidence: probability,
  }),
]);
export type WireAnswer = z.infer<typeof answerSchema>;

export const decisionResponseSchema = z.object({
  model: z.string().min(1).optional(),
  answers: z.record(z.string(), answerSchema),
  usage: z
    .object({
      input_tokens: z.number().int().min(0).optional(),
      output_tokens: z.number().int().min(0).optional(),
      cost: z.number().min(0).optional(),
      reasoning_tokens: z.number().int().min(0).optional(),
    })
    .optional(),
});

export function wireQuestion(question: DecisionQuestion): Record<string, unknown> {
  if (question.type === "noul" && question.criteria !== null) {
    return {
      type: question.type,
      instructions: question.instructions,
      criteria: { true: question.criteria },
    };
  }
  if (question.type === "noul") {
    return { type: question.type, instructions: question.instructions };
  }
  return { type: question.type, instructions: question.instructions, criteria: question.criteria };
}

function sumsToOne(values: readonly number[]): boolean {
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.abs(total - 1) <= PROBABILITY_SUM_TOLERANCE;
}

function normalizeChoice(
  criteria: Readonly<Record<string, string | null>>,
  answer: Extract<WireAnswer, { type: "choice" }>,
): DecisionAnswer | null {
  if (Object.hasOwn(criteria, answer.choice) === false) return null;
  const probabilities: Record<string, number> = {};
  for (const option of Object.keys(criteria)) {
    probabilities[option] = answer.probabilities[option] ?? 0;
  }
  const hasUnknown = Object.keys(answer.probabilities).some(
    (option) => Object.hasOwn(criteria, option) === false,
  );
  if (hasUnknown || sumsToOne(Object.values(probabilities)) === false) return null;
  return { type: "choice", choice: answer.choice, probabilities, confidence: answer.confidence };
}

function scoreProbabilities(
  levelCount: number,
  raw: number[] | Readonly<Record<string, number>>,
): readonly number[] | null {
  const values: number[] = [];
  for (let level = 0; level < levelCount; level += 1) {
    const value = Array.isArray(raw) ? raw[level] : raw[String(level)];
    if (value === undefined) return null;
    values.push(value);
  }
  const extra = Array.isArray(raw) ? raw.length : Object.keys(raw).length;
  return extra === levelCount && sumsToOne(values) ? values : null;
}

export function normalizeAnswer(
  question: DecisionQuestion,
  answer: WireAnswer,
): DecisionAnswer | null {
  if (question.type !== answer.type) return null;
  if (answer.type === "noul") return { type: "noul", noul: answer.noul };
  if (answer.type === "choice" && question.type === "choice") {
    return normalizeChoice(question.criteria, answer);
  }
  if (answer.type === "score" && question.type === "score") {
    const probabilities = scoreProbabilities(question.criteria.length, answer.probabilities);
    if (probabilities === null || answer.score > question.criteria.length - 1) return null;
    return { type: "score", score: answer.score, probabilities, confidence: answer.confidence };
  }
  return null;
}
