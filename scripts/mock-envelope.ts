/** Keyword -> envelope selection for the mock LLM (deterministic). */
import { wave4SceneEnvelopeForPrompt } from "./mock-3d.js";
import { narratedEnvelopeForPrompt } from "./mock-narrated.js";
import { artifactEnvelopeForPrompt, artifactPatchEnvelopeForPrompt } from "./mock-artifact.js";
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
  "failed validation",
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
const PYTHON_SCENE_CODE = [
  "from manim import *",
  "class PythonSine(Scene):",
  "    def construct(self):",
  "        axes = Axes(x_range=[-6.28, 6.28], y_range=[-1.4, 1.4])",
  "        freq = ValueTracker(1, name='freq', min=0.2, max=4, step=0.1)",
  "        curve = axes.plot(lambda x: sin(freq.get_value() * x), color=BLUE)",
  "        self.play(Create(axes), run_time=1)",
  "        self.play(Create(curve), run_time=2)",
  "        self.wait(1)",
].join("\n");

const PYTHON_ESCAPE_CODE = [
  "import os",
  "class Escape(Scene):",
  "    def construct(self):",
  "        data = open('/etc/passwd').read()",
  "        self.add(Text(data))",
].join("\n");

export function envelopeForPrompt(prompt: string, historyHasScene: boolean): Envelope {
  // User turn = request paragraph, then context (scene JSON, artifact
  // outline, hints). Keyword fixtures must match the request only, or
  // context words ("artifact", scene titles) hijack every turn.
  const request = prompt.split("\n\n")[0] ?? prompt;
  const text = request.toLowerCase();
  if (hasAny(prompt.toLowerCase(), REPAIR_MARKERS)) {
    // Repair turns name the original request first; answer in kind.
    const original = text.replace(/^original request:\s*/, "");
    return (
      narratedEnvelopeForPrompt(original) ??
      wave4SceneEnvelopeForPrompt(original) ??
      topicSceneEnvelope(original)
    );
  }
  const narrated = narratedEnvelopeForPrompt(text);
  if (narrated !== null) return narrated;
  // M4 python escape hatch fixtures (e2e/python.spec.ts): a valid shim
  // scene, and an escape attempt the sandbox must deny (then repair).
  const artifactPatch = artifactPatchEnvelopeForPrompt(text);
  if (artifactPatch !== null) return artifactPatch;
  const artifact = artifactEnvelopeForPrompt(text);
  if (artifact !== null) return artifact;
  if (text.includes("python escape")) {
    return { kind: "python", code: PYTHON_ESCAPE_CODE, note: "Mock python escape attempt." };
  }
  if (text.includes("python")) {
    return { kind: "python", code: PYTHON_SCENE_CODE, note: "Mock python scene." };
  }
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
  const wave4 = wave4SceneEnvelopeForPrompt(text);
  if (wave4 !== null) return wave4;
  return topicSceneEnvelope(text);
}
