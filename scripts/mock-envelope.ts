/** Keyword -> envelope selection for the mock LLM (deterministic). */
import { pendulumSceneEnvelope, sineSceneEnvelope, type Envelope } from "./mock-scenes.js";

const TOPICS: readonly (readonly [string, string])[] = [
  ["projectile", "Projectile motion (mock)"],
  ["derivative", "Derivative tangent (mock)"],
  ["integral", "Integral area (mock)"],
  ["sorting", "Sorting bars (mock)"],
  ["binary search", "Binary search (mock)"],
  ["vector field", "Vector field (mock)"],
  ["matrix", "Matrix transform (mock)"],
  ["attention", "Attention mechanism (mock)"],
  ["fourier", "Fourier series sine plot (mock)"],
  ["probability", "Probability distribution plot (mock)"],
  ["sine", "Sine plot (mock)"],
  ["wave", "Wave interference (mock)"],
];

function topicSceneEnvelope(prompt: string): Envelope {
  if (prompt.includes("pendulum")) return pendulumSceneEnvelope();
  const topic = TOPICS.find(([keyword]) => prompt.includes(keyword));
  return sineSceneEnvelope(topic === undefined ? "Sine plot (mock)" : topic[1]);
}

function patchEnvelope(prompt: string): Envelope {
  const ops: Envelope[] = [
    { op: "replace", path: "/background", value: prompt.includes("red") ? "#450a0a" : "#111827" },
  ];
  if (prompt.includes("bigger")) {
    ops.push({ op: "replace", path: "/size/width", value: 1280 });
    ops.push({ op: "replace", path: "/size/height", value: 720 });
  }
  ops.push({
    op: "add",
    path: "/nodes/-",
    value: { id: "patch-note", kind: "text", content: "Patched by mock", fontSize: 0.4 },
  });
  return { kind: "patch", ops, note: "Mock patch applied." };
}

const REPAIR_MARKERS = [
  "repair",
  "previous output",
  "validation error",
  "fix the json",
  "invalid json",
];
const PATCH_MARKERS = ["patch", "red", "bigger", "smaller", "rename", "make it"];
const SCENE_VERBS = ["draw", "animate", "show", "create", "visualize", "visualise", "plot"];
const hasAny = (text: string, markers: readonly string[]): boolean =>
  markers.some((marker) => text.includes(marker));

export function isSlowPrompt(prompt: string): boolean {
  return prompt.toLowerCase().includes("slow");
}

/**
 * Pick the envelope for one turn (`prompt` is the last user message):
 * repair -> valid scene, "invalid" -> broken scene (repair-loop fixture),
 * explain/clarify -> text envelopes, patch keywords with a scene in
 * history -> RFC 6902 ops, otherwise a topic scene (default sine plot).
 */
export function envelopeForPrompt(prompt: string, historyHasScene: boolean): Envelope {
  const text = prompt.toLowerCase();
  if (hasAny(text, REPAIR_MARKERS)) return topicSceneEnvelope(text);
  if (text.includes("invalid")) {
    return { kind: "scene", scene: { version: 2, id: "broken", title: "Broken (mock)" } };
  }
  if (text.includes("explain") && !hasAny(text, SCENE_VERBS)) {
    return {
      kind: "explain",
      text: "Mock explanation: the quantity changes at a rate set by its derivative.",
    };
  }
  if (text.includes("clarify") || text.includes("something cool")) {
    return { kind: "clarify", text: "Which topic should the scene show, and with which sliders?" };
  }
  if (historyHasScene && hasAny(text, PATCH_MARKERS)) return patchEnvelope(text);
  return topicSceneEnvelope(text);
}
