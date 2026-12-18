import type { Scene } from "@manimize/ir";
import {
  guardInjection,
  qualityGate,
  rankTemplates,
  routeIntent,
  triageRepair,
  type DecisionCall,
  type Intent,
  type TemplateCandidate,
} from "./decision/index.js";
import { GENERATION_LIMITS } from "./config.js";
import type { DecisionHooks } from "./pipeline/index.js";
import type { RouteIntent } from "./pipeline/prompt.js";

/**
 * Coordinator glue: adapts the Jev decision points (decision/) to the
 * pipeline's structural DecisionHooks. Works with port/provider null —
 * every point then uses its deterministic fallback.
 */
export interface DecisionHooksInput {
  readonly call: DecisionCall;
  readonly templates: readonly TemplateCandidate[];
  readonly currentScene: Scene | null;
  readonly prompt: string;
}

const INTENT_MAP: Readonly<Record<Intent, RouteIntent>> = {
  "new-scene": "scene",
  "patch-edit": "patch",
  "explain-only": "explain",
  clarify: "clarify",
};

function sceneSummary(scene: Scene | null): string | null {
  if (scene === null) return null;
  return `${scene.title}; ${scene.nodes.length} nodes; params: ${scene.parameters
    .map((parameter) => parameter.id)
    .join(", ")}`;
}

export function createDecisionHooks(input: DecisionHooksInput): DecisionHooks {
  const { call, templates, currentScene, prompt } = input;
  return {
    guard: async ({ prompt: guardPrompt }) => {
      const outcome = await guardInjection(call, { prompt: guardPrompt });
      return {
        allowed: outcome.decision.action === "allow",
        reason:
          outcome.decision.action === "refuse"
            ? "Request refused by the injection/unsafe guard."
            : null,
        log: outcome.log,
      };
    },
    route: async ({ prompt: routePrompt, hasScene }) => {
      const outcome = await routeIntent(call, {
        prompt: routePrompt,
        hasScene,
        sceneSummary: sceneSummary(currentScene),
      });
      return { intent: INTENT_MAP[outcome.decision], log: outcome.log };
    },
    templateHint: async ({ prompt: hintPrompt }) => {
      const outcome = await rankTemplates(call, { prompt: hintPrompt, templates });
      return {
        templateId: outcome.decision.isHint ? outcome.decision.templateId : null,
        log: outcome.log,
      };
    },
    repairTriage: async ({ issues, attempt }) => {
      const outcome = await triageRepair(call, {
        prompt,
        errorSummary: issues.map((issue) => `${issue.path}: ${issue.message}`).join("; "),
        attempt,
        maxAttempts: GENERATION_LIMITS.maxRepairAttempts,
        sceneSummary: sceneSummary(currentScene),
      });
      return {
        action: outcome.decision === "ask-user" ? "give-up" : outcome.decision,
        log: outcome.log,
      };
    },
    quality: async ({ scene, prompt: qualityPrompt }) => {
      const outcome = await qualityGate(call, {
        prompt: qualityPrompt,
        sceneSummary: sceneSummary(scene) ?? scene.title,
      });
      return {
        score: outcome.decision.normalizedScore ?? 1,
        feedback:
          outcome.decision.action === "auto-repair"
            ? "Decision model scored the scene low on prompt match or legibility; improve it."
            : null,
        log: outcome.log,
      };
    },
  };
}
