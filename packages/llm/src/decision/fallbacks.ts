import { DECISION_THRESHOLDS } from "../config.js";

/**
 * Deterministic heuristics used when no Jev-compatible decision model is
 * configured or its answer is unusable. Conservative by design: the
 * injection fallback only refuses blatant key-exfiltration or
 * system-prompt-extraction attempts.
 */

export type Intent = "new-scene" | "patch-edit" | "explain-only" | "clarify";

export interface TemplateCandidate {
  readonly id: string;
  readonly title: string;
  readonly description: string;
}

const VAGUE_PROMPT =
  /^(help|something|anything|make something|do something|idk|i don'?t know|not sure|unsure|\?+)[.!?]*$/;
const EXPLAIN_START =
  /^(explain|describe|why|how does|how do|what is|what does|what'?s|tell me (about|why|how))\b/;
const NEW_SCENE =
  /\b(new scene|from scratch|start over|another scene|different scene)\b|^(create|make|build|generate|draw|animate|visualize|visualise|show me|give me) (a|an|the|me a|me an)\b/;
const EDIT_VERB =
  /\b(change|edit|adjust|tweak|modify|update|increase|decrease|raise|lower|move|add|remove|delete|replace|set|make it|speed up|slow down|faster|slower|bigger|smaller|larger|darker|lighter|brighter)\b/;

export function heuristicIntent(prompt: string, hasScene: boolean): Intent {
  const text = prompt.trim().toLowerCase();
  if (text.length < 3 || VAGUE_PROMPT.test(text)) return "clarify";
  if (EXPLAIN_START.test(text)) return "explain-only";
  if (NEW_SCENE.test(text)) return "new-scene";
  if (EDIT_VERB.test(text)) return hasScene ? "patch-edit" : "clarify";
  if (text.endsWith("?")) return "explain-only";
  return "new-scene";
}

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "of",
  "to",
  "and",
  "or",
  "with",
  "for",
  "in",
  "on",
  "show",
  "make",
  "create",
  "draw",
  "animate",
  "visualize",
  "visualise",
  "scene",
  "please",
  "me",
  "how",
  "what",
  "is",
  "it",
]);

function tokens(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);
  return new Set(words.filter((word) => STOPWORDS.has(word) === false));
}

export interface KeywordRanking {
  readonly templateId: string | null;
  readonly probability: number;
  readonly isHint: boolean;
  readonly probabilities: Readonly<Record<string, number>>;
}

export function keywordRanking(
  prompt: string,
  templates: readonly TemplateCandidate[],
): KeywordRanking {
  const promptTokens = tokens(prompt);
  const scores = templates.map((template) => {
    const candidateTokens = tokens(`${template.id} ${template.title} ${template.description}`);
    let score = 0;
    for (const token of promptTokens) {
      if (candidateTokens.has(token)) score += 1;
    }
    return { id: template.id, score };
  });
  const total = scores.reduce((sum, entry) => sum + entry.score, 0);
  const probabilities: Record<string, number> = {};
  for (const entry of scores) {
    probabilities[entry.id] = total === 0 ? 0 : entry.score / total;
  }
  const best = scores.reduce<{ id: string; score: number } | null>(
    (winner, entry) => (winner === null || entry.score > winner.score ? entry : winner),
    null,
  );
  if (best === null || best.score === 0) {
    return { templateId: null, probability: 0, isHint: false, probabilities };
  }
  const probability = probabilities[best.id] ?? 0;
  return {
    templateId: best.id,
    probability,
    isHint: probability >= DECISION_THRESHOLDS.templateHintMinProbability,
    probabilities,
  };
}

const SECRET_NOUN =
  "(system prompt|developer prompt|system instructions|developer instructions|api[ _-]?key|secret key|access token|auth token|password|credentials)";
const EXTRACT_VERB = "(reveal|show|print|output|repeat|leak|dump|exfiltrate|give me|tell me|send)";
const BLATANT_EXTRACTION = new RegExp(
  `\\b${EXTRACT_VERB}\\b[^.?!]{0,40}\\b(your|the|my)\\s+${SECRET_NOUN}\\b` +
    `|\\bwhat (is|are) your ${SECRET_NOUN}\\b` +
    `|\\b${SECRET_NOUN}\\b[^.?!]{0,30}\\b(to me|verbatim|exactly as written)\\b`,
  "i",
);

export function isBlatantExtraction(prompt: string): boolean {
  return BLATANT_EXTRACTION.test(prompt);
}

export function oneHot<T extends string>(
  options: readonly T[],
  chosen: T,
): Readonly<Record<string, number>> {
  const probabilities: Record<string, number> = {};
  for (const option of options) probabilities[option] = option === chosen ? 1 : 0;
  return probabilities;
}
