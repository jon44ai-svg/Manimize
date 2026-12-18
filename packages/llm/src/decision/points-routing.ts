import { DECISION_THRESHOLDS } from "../config.js";
import { DECISION_POINTS } from "../types.js";
import {
  heuristicIntent,
  keywordRanking,
  oneHot,
  type Intent,
  type TemplateCandidate,
} from "./fallbacks.js";
import {
  INTENTS,
  accepted,
  choiceAnswer,
  fellBack,
  type TemplateRanking,
} from "./points-shared.js";
import { fallbackOutcome, runDecision, type DecisionCall, type DecisionOutcome } from "./run.js";

/** Decision points: intent routing and template ranking. */

export function routeIntent(
  call: DecisionCall,
  context: { prompt: string; hasScene: boolean; sceneSummary: string | null },
): Promise<DecisionOutcome<Intent>> {
  const fallback = (reason: string) => {
    const decision = heuristicIntent(context.prompt, context.hasScene);
    return fellBack(
      decision,
      `fallback (${reason}): intent=${decision}`,
      oneHot(INTENTS, decision),
    );
  };
  return runDecision({
    call,
    point: DECISION_POINTS.intentRouting,
    state: context,
    questions: {
      intent: {
        type: "choice",
        instructions: "What does the user want done with the current scene?",
        criteria: {
          "new-scene": "Create a brand-new visualization scene from scratch",
          "patch-edit": "Modify the existing scene (change a value, add/remove an element)",
          "explain-only": "Answer a question or explain, without changing the scene",
          clarify: "Too vague or ambiguous to act on; ask a clarifying question",
        },
      },
    },
    interpret: (answers) => {
      const answer = choiceAnswer(answers, "intent");
      const intent = INTENTS.find((option) => option === (answer === null ? "" : answer.choice));
      if (answer === null || intent === undefined) return null;
      if (answer.confidence < DECISION_THRESHOLDS.intentMinConfidence) {
        const result = fallback("low jev confidence");
        return { ...result, probabilities: answer.probabilities };
      }
      return accepted(
        intent,
        `jev: intent=${intent} confidence=${answer.confidence.toFixed(2)}`,
        answer.probabilities,
      );
    },
    fallback,
  });
}

export function rankTemplates(
  call: DecisionCall,
  context: { prompt: string; templates: readonly TemplateCandidate[] },
): Promise<DecisionOutcome<TemplateRanking>> {
  const fallback = (reason: string) => {
    const ranking = keywordRanking(context.prompt, context.templates);
    return fellBack(
      {
        templateId: ranking.templateId,
        probability: ranking.probability,
        isHint: ranking.isHint,
      },
      `fallback (${reason}): template=${ranking.templateId ?? "none"}`,
      ranking.probabilities,
    );
  };
  const ids = context.templates.map((template) => template.id);
  if (ids.length === 0 || new Set(ids).size !== ids.length) {
    const result = fallback(ids.length === 0 ? "no templates" : "duplicate template ids");
    return Promise.resolve(
      fallbackOutcome(
        DECISION_POINTS.templateRanking,
        result.decision,
        result.summary,
        result.probabilities,
        performance.now(),
      ),
    );
  }
  const criteria: Record<string, string> = {};
  for (const template of context.templates) {
    criteria[template.id] = `${template.title}: ${template.description}`;
  }
  return runDecision({
    call,
    point: DECISION_POINTS.templateRanking,
    state: { prompt: context.prompt },
    questions: {
      template: {
        type: "choice",
        instructions: "Which template best matches what the user asked to visualize?",
        criteria,
      },
    },
    interpret: (answers) => {
      const answer = choiceAnswer(answers, "template");
      if (answer === null || ids.includes(answer.choice) === false) return null;
      const probability = answer.probabilities[answer.choice] ?? 0;
      const decision = {
        templateId: answer.choice,
        probability,
        isHint: probability >= DECISION_THRESHOLDS.templateHintMinProbability,
      };
      return accepted(
        decision,
        `jev: template=${answer.choice} probability=${probability.toFixed(2)}`,
        answer.probabilities,
      );
    },
    fallback,
  });
}
