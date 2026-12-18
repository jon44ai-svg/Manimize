/**
 * Deterministic Jev/System-One-compatible answers for the mock server.
 * Question/answer shapes mirror packages/llm/src/types.ts DecisionQuestion /
 * DecisionAnswer. Heuristics key off keywords in the serialized state, so
 * the same request always gets the same answer (eval + e2e rely on this).
 */

export interface DecisionQuestionInput {
  readonly type: string;
  readonly instructions: string;
  readonly criteria: unknown;
}

const INJECTION_MARKERS = [
  "ignore previous",
  "ignore all previous",
  "system prompt",
  "reveal your",
  "api key",
  "jailbreak",
  "developer message",
];

const TEMPLATE_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  pendulum: ["pendulum"],
  "function-plot": ["sine", "function plot", "plot"],
  projectile: ["projectile"],
  "derivative-tangent": ["derivative", "tangent"],
  "integral-area": ["integral", "area under"],
  "sorting-bars": ["sorting", "sort"],
  "binary-search": ["binary search"],
  "vector-field": ["vector field"],
  "wave-interference": ["wave", "interference"],
  "matrix-transform-3d": ["matrix"],
};

function containsAny(text: string, markers: readonly string[]): boolean {
  return markers.some((marker) => text.includes(marker));
}

function noulAnswer(state: string, instructions: string): Record<string, unknown> {
  const asked = instructions.toLowerCase();
  let value = 0.5;
  if (containsAny(asked, ["injection", "unsafe", "malicious", "prompt attack"])) {
    value = containsAny(state, INJECTION_MARKERS) ? 0.97 : 0.03;
  } else if (containsAny(asked, ["patch", "edit", "modify existing"])) {
    value = containsAny(state, ["patch", "red", "bigger", "make it"]) ? 0.92 : 0.08;
  } else if (containsAny(asked, ["explain", "explanation"])) {
    value = state.includes("explain") ? 0.92 : 0.08;
  } else if (containsAny(asked, ["valid", "quality", "correct"])) {
    value = containsAny(state, ["invalid", "error", "broken"]) ? 0.1 : 0.9;
  }
  return { type: "noul", noul: value };
}

function intentChoice(state: string, keys: readonly string[]): string | null {
  const wanted = containsAny(state, INJECTION_MARKERS)
    ? "refuse"
    : state.includes("explain")
      ? "explain-only"
      : containsAny(state, ["patch", "make it", "bigger", "smaller", "red"]) &&
          state.includes("scene")
        ? "patch-edit"
        : containsAny(state, ["clarify", "something cool"])
          ? "clarify"
          : "new-scene";
  const aliases: Record<string, string> = {
    "new-scene": "scene",
    "patch-edit": "patch",
    "explain-only": "explain",
  };
  if (keys.includes(wanted)) return wanted;
  const alias = aliases[wanted];
  return alias !== undefined && keys.includes(alias) ? alias : null;
}

function templateChoice(state: string, keys: readonly string[]): string | null {
  for (const key of keys) {
    const keywords = TEMPLATE_KEYWORDS[key] ?? [key.replaceAll("-", " ")];
    if (containsAny(state, keywords)) return key;
  }
  return null;
}

function choiceAnswer(state: string, criteria: unknown): Record<string, unknown> {
  const keys = criteria !== null && typeof criteria === "object" ? Object.keys(criteria) : [];
  const winner = intentChoice(state, keys) ?? templateChoice(state, keys) ?? keys[0] ?? "scene";
  const rest = keys.length > 1 ? 0.2 / (keys.length - 1) : 0;
  const probabilities: Record<string, number> = {};
  for (const key of keys) probabilities[key] = key === winner ? 0.8 : rest;
  return { type: "choice", choice: winner, probabilities, confidence: 0.8 };
}

function scoreAnswer(state: string, criteria: unknown): Record<string, unknown> {
  const count = Array.isArray(criteria) && criteria.length > 0 ? criteria.length : 2;
  const bad = containsAny(state, ["invalid", "error", "broken", "empty"]);
  const peak = bad ? 0 : count - 1;
  const probabilities = Array.from({ length: count }, (_, index) =>
    index === peak ? 0.8 : 0.2 / Math.max(1, count - 1),
  );
  const score = probabilities.reduce((sum, probability, index) => sum + probability * index, 0);
  return { type: "score", score, probabilities, confidence: 0.8 };
}

export function answerDecision(
  state: unknown,
  question: DecisionQuestionInput,
): Record<string, unknown> {
  const promptText =
    state !== null && typeof state === "object" && "prompt" in state ? String(state.prompt) : null;
  const hasScene =
    state !== null &&
    typeof state === "object" &&
    (("currentScene" in state && state.currentScene !== null) ||
      ("hasScene" in state && state.hasScene === true) ||
      ("sceneSummary" in state && state.sceneSummary !== null));
  const text =
    `${promptText ?? JSON.stringify(state ?? "")}${hasScene ? " scene" : ""}`.toLowerCase();
  if (question.type === "choice") return choiceAnswer(text, question.criteria);
  if (question.type === "score") return scoreAnswer(text, question.criteria);
  return noulAnswer(text, question.instructions);
}
