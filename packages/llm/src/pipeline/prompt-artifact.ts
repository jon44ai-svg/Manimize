import type { Artifact } from "@manimize/ir";

/** Artifact envelope contract lines, guidance, and user-turn outline. */

export const ARTIFACT_ENVELOPE_LINES: readonly string[] = [
  '{"kind":"artifact","artifact":{"title":"...","artifactPrompt":"standing instruction for this artifact","blocks":[{"kind":"text","id":"intro","markdown":"...","narration":"spoken version of this block"},{"kind":"diagram","id":"main","title":"...","scene":{...}}]},"note":"..."} — a complete multi-diagram artifact: ordered diagram blocks (each a full Scene IR scene) and markdown text blocks explaining between them.',
  '{"kind":"artifact-patch","ops":[{"op":"add-text","blockId":"note-1","markdown":"...","narration":"..."},{"op":"add-diagram","blockId":"extra","scene":{...}},{"op":"edit-text","blockId":"intro","markdown":"...","narration":"..."},{"op":"edit-diagram","blockId":"main","scene":{...}},{"op":"move-block","blockId":"extra","index":1},{"op":"remove-block","blockId":"note-1"},{"op":"set-title","title":"..."},{"op":"set-artifact-prompt","artifactPrompt":"..."}],"note":"what changed"} — edit the current artifact block by block; add-diagram/add-text accept an optional index, omitted appends.',
];

export const ARTIFACT_GUIDANCE =
  'Artifact guidance: one idea that fits one scene stays a scene/patch. Split into an artifact when the request compares things, walks through steps or stages, shows before/after, or one scene would crowd distinct quantities — one diagram per idea, with a short markdown text block before/between diagrams explaining what to notice and how diagrams connect. Never duplicate a diagram to pad an artifact. When a current artifact is given, prefer artifact-patch for adding/editing/reordering blocks and patch for small edits inside the current scene; send a whole new artifact only when the structure changes wholesale. Set artifactPrompt only for a standing instruction that should govern future edits of this artifact. Narration: when the user asks for narration/voiceover/a spoken explanation (or a lesson walkthrough to play aloud), give every text block a narration string — its spoken script, plain sentences to read aloud: no markdown/LaTeX/code, numbers and symbols spelled out ("three point one four", "x squared"), one idea per sentence, 40-90 words per block, same language as the user. It complements the markdown, never copies it verbatim. Omit narration when not asked for.';

/**
 * Current artifact as an outline: block ids/kinds/titles and full text
 * markdown (so edit-text can rewrite it), but diagram scenes summarized
 * — the current scene JSON above already carries the first diagram in
 * full, and resending every scene would blow the token budget.
 */
export function artifactOutline(artifact: Artifact): string {
  const lines = [
    `Current artifact: "${artifact.title}" (id ${artifact.id}), ${artifact.blocks.length} blocks in order:`,
  ];
  artifact.blocks.forEach((block, index) => {
    if (block.kind === "text") {
      lines.push(`${index}. text block "${block.id}": ${JSON.stringify(block.markdown)}`);
    } else {
      const title = block.title ?? block.scene.title;
      lines.push(
        `${index}. diagram block "${block.id}": "${title}" (scene ${block.scene.id}, ${block.scene.nodes.length} nodes)`,
      );
    }
  });
  lines.push(
    "Address blocks by these ids in artifact-patch ops. The first diagram is the current scene above.",
  );
  return lines.join("\n");
}
