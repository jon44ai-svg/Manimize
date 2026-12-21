import type { Scene } from "@manimize/ir";

/**
 * One edit to the current artifact (artifact-patch envelope). Validated
 * form: diagram scenes are already auto-fixed, validated and cap-checked.
 * `index: null` appends; `title: null` leaves/omits the block title;
 * `narration: null` means the text block carries no spoken script.
 */
export type ArtifactBlockOp =
  | {
      readonly op: "add-diagram";
      readonly blockId: string;
      readonly title: string | null;
      readonly scene: Scene;
      readonly index: number | null;
    }
  | {
      readonly op: "add-text";
      readonly blockId: string;
      readonly markdown: string;
      readonly narration: string | null;
      readonly index: number | null;
    }
  | {
      readonly op: "edit-text";
      readonly blockId: string;
      readonly markdown: string;
      readonly narration: string | null;
    }
  | {
      readonly op: "edit-diagram";
      readonly blockId: string;
      readonly title: string | null;
      readonly scene: Scene;
    }
  | { readonly op: "remove-block"; readonly blockId: string }
  | { readonly op: "move-block"; readonly blockId: string; readonly index: number }
  | { readonly op: "set-title"; readonly title: string }
  | { readonly op: "set-artifact-prompt"; readonly artifactPrompt: string };
