import type { Scene } from "@manimize/ir";
import { narrationScriptText, narrationSrt } from "../artifact-ui/narrationScript";
import { datedExportFilename, saveFile } from "../platform/index";
import type { SaveFileResult } from "../platform/index";

/**
 * Narration sidecar downloads (.txt script + .srt subtitles) for the
 * unified export panel. Text comes from the narration stream's pure
 * functions (artifact-ui/narrationScript.ts — stub on this branch,
 * coordinator replaces it); saving goes through the platform save
 * port like every export, so Android writes to Downloads and every
 * outcome is a result the panel toasts. Null text is reported as a
 * visible failure, never an empty file or silence.
 */

export interface NarrationTexts {
  readonly scriptText: string | null;
  readonly srtText: string | null;
}

export function narrationTextsFor(scene: Scene): NarrationTexts {
  return { scriptText: narrationScriptText(scene), srtText: narrationSrt(scene) };
}

/** True when at least one narration file can be downloaded. */
export function narrationAvailable(texts: NarrationTexts): boolean {
  return texts.scriptText !== null || texts.srtText !== null;
}

const UNAVAILABLE: SaveFileResult = {
  kind: "failed",
  detail: "Narration script unavailable for this scene.",
};

export async function saveNarrationFiles(
  sceneTitle: string,
  texts: NarrationTexts,
  date: Date = new Date(),
): Promise<readonly SaveFileResult[]> {
  if (!narrationAvailable(texts)) return [UNAVAILABLE];
  const outcomes: SaveFileResult[] = [];
  if (texts.scriptText !== null) {
    outcomes.push(
      await saveFile({
        filename: datedExportFilename(`${sceneTitle} narration`, "txt", date),
        mimeType: "text/plain",
        data: texts.scriptText,
      }),
    );
  }
  if (texts.srtText !== null) {
    outcomes.push(
      await saveFile({
        filename: datedExportFilename(`${sceneTitle} narration`, "srt", date),
        mimeType: "application/x-subrip",
        data: texts.srtText,
      }),
    );
  }
  return outcomes;
}
