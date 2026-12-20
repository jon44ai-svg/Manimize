/** Deterministic artifact envelopes for the mock LLM (multi-diagram). */
import { pendulumSceneEnvelope, sineSceneEnvelope, type Envelope } from "./mock-scenes.js";

const TOPIC_WORDS = [
  "sine",
  "cosine",
  "pendulum",
  "gradient",
  "descent",
  "loss",
  "matrix",
  "transform",
  "bayes",
  "prior",
  "posterior",
  "wave",
];

function sceneOf(envelope: Envelope): unknown {
  return envelope["scene"];
}

/**
 * Artifact creation fixture: text, sine diagram, bridge text, pendulum
 * diagram. Triggered by explicit artifact / multi-diagram wording.
 */
export function artifactEnvelopeForPrompt(prompt: string): Envelope | null {
  const wantsArtifact =
    prompt.includes("artifact") ||
    prompt.includes("two diagrams") ||
    prompt.includes("multiple diagrams") ||
    prompt.includes("separate diagrams");
  if (!wantsArtifact) return null;
  const topic = TOPIC_WORDS.filter((word) => prompt.includes(word)).join(" ");
  const topicLabel = topic.length > 0 ? topic : "sine pendulum wave";
  return {
    kind: "artifact",
    note: "Mock multi-diagram artifact with explanation between diagrams.",
    artifact: {
      title: `Artifact: ${topicLabel} (mock)`,
      artifactPrompt: "Keep notation consistent across diagrams (mock).",
      blocks: [
        {
          kind: "text",
          id: "intro",
          markdown: `Comparing ${topicLabel}: a sine wave first, then a pendulum.`,
        },
        {
          kind: "diagram",
          id: "sine",
          title: "Sine wave",
          scene: sceneOf(sineSceneEnvelope("Sine wave (mock)")),
        },
        {
          kind: "text",
          id: "bridge",
          markdown: "A pendulum traces the same rhythm; its angle follows a sine-like wave.",
        },
        {
          kind: "diagram",
          id: "pendulum",
          title: "Pendulum",
          scene: sceneOf(pendulumSceneEnvelope()),
        },
      ],
    },
  };
}

const PATCH_MARKERS: readonly (readonly [string, () => Envelope])[] = [
  [
    "set the artifact prompt",
    () => ({
      kind: "artifact-patch",
      note: "Mock artifact prompt updated.",
      ops: [
        {
          op: "set-artifact-prompt",
          artifactPrompt: "Always keep identical axes across diagrams (mock).",
        },
      ],
    }),
  ],
  [
    "reorder",
    () => ({
      kind: "artifact-patch",
      note: "Mock blocks reordered.",
      ops: [{ op: "move-block", blockId: "diagram-1", index: 0 }],
    }),
  ],
  [
    "edit the intro",
    () => ({
      kind: "artifact-patch",
      note: "Mock intro edited.",
      ops: [{ op: "edit-text", blockId: "intro", markdown: "Shorter intro (mock)." }],
    }),
  ],
  [
    "add another diagram",
    () => ({
      kind: "artifact-patch",
      note: "Mock diagram added.",
      ops: [
        { op: "add-text", blockId: "bridge", markdown: "Now the derivative (mock)." },
        {
          op: "add-diagram",
          blockId: "extra-diagram",
          title: "Derivative",
          scene: sceneOf(sineSceneEnvelope("Derivative (mock)")),
        },
      ],
    }),
  ],
  [
    "add a text block",
    () => ({
      kind: "artifact-patch",
      note: "Mock text block added.",
      ops: [
        {
          op: "add-text",
          blockId: "explanation",
          markdown: "The diagram shows the quantity changing over time (mock).",
        },
      ],
    }),
  ],
];

/** Artifact-patch fixture; null when the prompt is not a block edit. */
export function artifactPatchEnvelopeForPrompt(prompt: string): Envelope | null {
  if (!prompt.includes("artifact")) return null;
  const match = PATCH_MARKERS.find(([marker]) => prompt.includes(marker));
  return match === undefined ? null : match[1]();
}
