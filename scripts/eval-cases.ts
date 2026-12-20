/**
 * Eval case catalog: 22 generation prompts + labeled decision cases.
 * Expectations are deliberately loose for real models (kind + any-of
 * keywords in the envelope text) and exact enough for the mock, so
 * `eval --mock` is a deterministic regression gate for the harness itself.
 */

export type EnvelopeKind =
  | "scene"
  | "patch"
  | "explain"
  | "clarify"
  | "artifact"
  | "artifact-patch";

export interface GenerationCase {
  readonly id: string;
  readonly prompt: string;
  readonly expectedKinds: readonly EnvelopeKind[];
  /** Pass when the envelope text contains at least one (lowercase). */
  readonly keywords: readonly string[];
  /** Send a prior scene in history (patch cases). */
  readonly withSceneHistory: boolean;
}

type GenerationRow = readonly [
  string,
  string,
  readonly EnvelopeKind[],
  readonly string[],
  boolean?,
];

const GENERATION_ROWS: readonly GenerationRow[] = [
  ["pendulum-basic", "Show a pendulum with a length slider", ["scene"], ["pendulum"]],
  ["sine-plot", "Plot a sine wave with amplitude slider", ["scene"], ["sine"]],
  ["projectile", "Animate projectile motion, gravity slider", ["scene"], ["projectile"]],
  ["derivative", "Visualize derivative as a moving tangent", ["scene"], ["derivative", "tangent"]],
  ["integral", "Show integral as area under a curve", ["scene"], ["integral"]],
  ["sorting", "Animate sorting bars with bubble sort", ["scene"], ["sort"]],
  ["binary-search", "Show binary search over an array", ["scene"], ["binary"]],
  ["vector-field", "Draw a vector field of arrows", ["scene"], ["vector"]],
  ["wave-interference", "Show wave interference, two sources", ["scene"], ["wave", "interference"]],
  ["matrix-transform", "Animate a matrix transform of the plane", ["scene"], ["matrix"]],
  ["explain-derivative", "Explain what a derivative means", ["explain"], ["derivative", "rate"]],
  [
    "explain-pendulum",
    "Explain pendulum period vs length",
    ["explain"],
    ["pendulum", "period", "rate"],
  ],
  ["patch-red", "Make it red", ["patch"], ["#450a0a", "red", "background"], true],
  ["patch-bigger", "Make it bigger", ["patch"], ["1280", "width", "size"], true],
  [
    "patch-generic",
    "Patch the scene: rename and move things",
    ["patch"],
    ["patch", "background"],
    true,
  ],
  ["invalid-repair", "Create an invalid scene on purpose", ["scene"], ["sine", "plot", "scene"]],
  [
    "clarify-vague",
    "Clarify first: something cool but vague",
    ["clarify", "scene"],
    ["which", "topic", "scene"],
  ],
  ["attention", "Visualize attention in a transformer", ["scene"], ["attention"]],
  ["fourier", "Fourier series approximating square wave", ["scene"], ["fourier", "sine"]],
  ["probability", "Plot a probability distribution", ["scene"], ["probability", "distribution"]],
  [
    "artifact-compare",
    "Create an artifact comparing sine and pendulum diagrams with explanation text between them",
    ["artifact"],
    ["artifact", "diagram", "markdown"],
  ],
  [
    "artifact-add-text",
    "The current artifact has blocks intro (text) and diagram-1 (diagram). Add a text block after the diagram",
    ["artifact-patch"],
    ["add-text"],
  ],
];

export const GENERATION_CASES: readonly GenerationCase[] = GENERATION_ROWS.map(
  ([id, prompt, expectedKinds, keywords, withSceneHistory]) => ({
    id,
    prompt,
    expectedKinds,
    keywords,
    withSceneHistory: withSceneHistory ?? false,
  }),
);
