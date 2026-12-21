import type { Scene } from "@manimize/ir";

/**
 * COORDINATOR REPLACEMENT POINT (wave 4): the narration stream owns
 * this module. Stream D (export) codes against this frozen interface
 * only; replace these stubs with the real pure implementations at
 * integration — export-ui imports nothing else from narration.
 *
 * Contract: pure functions of the scene. `null` means the scene has
 * no narration script (export UI then says so honestly instead of
 * downloading an empty file). The stubs return null because this
 * branch has no narration data yet.
 */

/** Plain-text narration script for the scene, or null when none. */
export function narrationScriptText(scene: Scene): string | null {
  void scene;
  return null;
}

/** SubRip (.srt) subtitles timed to the scene, or null when none. */
export function narrationSrt(scene: Scene): string | null {
  void scene;
  return null;
}
