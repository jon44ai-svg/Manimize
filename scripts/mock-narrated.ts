/** Narrated-artifact mock fixtures (wave 4): text blocks carry
 * spoken narration scripts; see mock-3d.ts for keyword selection. */
import { surface3dEnvelope } from "./mock-3d.js";
import { sineSceneEnvelope, type Envelope } from "./mock-scenes.js";

const INTRO_NARRATION =
  "Welcome. In this short tour we will look at a surface that depends on two " +
  "variables at once. The height at each point is the sine of x times the cosine " +
  "of y, so the sheet rises and falls like a frozen wave in two directions.";
const BRIDGE_NARRATION =
  "Now compare that with an ordinary sine wave in two dimensions. It is exactly " +
  "one slice through the surface, taken where y is equal to zero. One variable " +
  "gives a curve; two variables give the whole sheet you just saw.";

/** Artifact whose text blocks carry spoken narration scripts. */
export function narratedArtifactEnvelope(): Envelope {
  const surface = surface3dEnvelope()["scene"];
  const sine = sineSceneEnvelope("Sine slice (mock)")["scene"];
  return {
    kind: "artifact",
    note: "Mock narrated artifact: surface, then its sine slice.",
    artifact: {
      title: "Narrated surface tour (mock)",
      artifactPrompt: "Keep narration on every text block (mock).",
      blocks: [
        {
          kind: "text",
          id: "intro",
          markdown: "A surface $z = \\sin(x)\\cos(y)$.",
          narration: INTRO_NARRATION,
        },
        { kind: "diagram", id: "surface", title: "Surface", scene: surface },
        {
          kind: "text",
          id: "bridge",
          markdown: "One slice of it is a sine wave.",
          narration: BRIDGE_NARRATION,
        },
        { kind: "diagram", id: "slice", title: "Sine slice", scene: sine },
      ],
    },
  };
}

/** Artifact-patch that adds/edits narration on a text block. */
export function narrationPatchEnvelope(): Envelope {
  return {
    kind: "artifact-patch",
    note: "Mock narration added to the intro text block.",
    ops: [
      {
        op: "edit-text",
        blockId: "intro",
        markdown: "A surface $z = \\sin(x)\\cos(y)$.",
        narration: INTRO_NARRATION,
      },
    ],
  };
}

const hasAny = (text: string, markers: readonly string[]): boolean =>
  markers.some((marker) => text.includes(marker));

/** Narration fixtures; checked before the generic artifact fixture. */
export function narratedEnvelopeForPrompt(text: string): Envelope | null {
  if (!hasAny(text, ["narration", "narrated", "voiceover"])) return null;
  if (text.includes("artifact") && hasAny(text, ["add", "edit", "update"])) {
    return narrationPatchEnvelope();
  }
  return narratedArtifactEnvelope();
}
