import { DIAGRAM_DWELL_SECONDS, NARRATION_BASE_WORDS_PER_MINUTE } from "../platform/speechConfig";
import { estimateSpeechSeconds, spokenTextForBlock } from "../platform/speechText";

/**
 * Narration script export (wave 4, frozen surface for the export
 * stream): `narrationScriptText(artifact, config?)` and
 * `narrationSrt(artifact, config?)` are pure functions over a
 * structural artifact shape (core @manimize/ir Artifact and the UI
 * artifact both satisfy it). Cue timings are estimates from
 * words-per-minute + diagram dwell — TTS audio itself cannot be
 * captured reliably in-browser (docs/NARRATION-SPEECH.md), so the
 * script/SRT is the honest export path.
 */

export type NarrationBlockInput =
  | {
      readonly kind: "text";
      readonly id: string;
      readonly markdown: string;
      readonly narration?: string;
    }
  | { readonly kind: "diagram"; readonly id: string; readonly title?: string };

export interface NarrationArtifactInput {
  readonly title: string;
  readonly blocks: readonly NarrationBlockInput[];
}

export interface NarrationScriptConfig {
  /** Speaking pace for timing estimates (rate-adjusted by caller). */
  readonly wordsPerMinute?: number;
  /** Seconds each diagram cue holds. */
  readonly diagramDwellSeconds?: number;
  /** Pause inserted between cues. */
  readonly cueGapSeconds?: number;
}

export interface NarrationCue {
  readonly blockId: string;
  readonly kind: "text" | "diagram";
  /** Spoken text, or the diagram marker for diagram cues. */
  readonly text: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
}

const DEFAULT_CUE_GAP_SECONDS = 0.4;
const MIN_CUE_SECONDS = 0.5;

export function narrationCues(
  artifact: NarrationArtifactInput,
  config: NarrationScriptConfig = {},
): readonly NarrationCue[] {
  const wordsPerMinute = config.wordsPerMinute ?? NARRATION_BASE_WORDS_PER_MINUTE;
  const dwell = config.diagramDwellSeconds ?? DIAGRAM_DWELL_SECONDS.default;
  const gap = config.cueGapSeconds ?? DEFAULT_CUE_GAP_SECONDS;
  const cues: NarrationCue[] = [];
  let cursor = 0;
  for (const block of artifact.blocks) {
    if (block.kind === "diagram") {
      const title = block.title?.trim() ?? "";
      const text = title.length > 0 ? `[Diagram: ${title}]` : "[Diagram]";
      cues.push({
        blockId: block.id,
        kind: "diagram",
        text,
        startSeconds: cursor,
        endSeconds: cursor + Math.max(dwell, MIN_CUE_SECONDS),
      });
      cursor += Math.max(dwell, MIN_CUE_SECONDS) + gap;
    } else {
      const text = spokenTextForBlock(block);
      if (text.length === 0) continue;
      const seconds = Math.max(estimateSpeechSeconds(text, wordsPerMinute), MIN_CUE_SECONDS);
      cues.push({
        blockId: block.id,
        kind: "text",
        text,
        startSeconds: cursor,
        endSeconds: cursor + seconds,
      });
      cursor += seconds + gap;
    }
  }
  return cues;
}

/** Plain-text narration script, one section per block. */
export function narrationScriptText(
  artifact: NarrationArtifactInput,
  config: NarrationScriptConfig = {},
): string {
  const lines: string[] = [`# ${artifact.title} — narration script`, ""];
  for (const cue of narrationCues(artifact, config)) {
    lines.push(cue.text, "");
  }
  lines.push(
    "(Timings in the .srt export are estimates from words-per-minute; " +
      "text-to-speech audio cannot be captured reliably in the browser.)",
  );
  return `${lines.join("\n")}\n`;
}

function srtTimestamp(totalSeconds: number): string {
  const millis = Math.round(totalSeconds * 1000);
  const hours = Math.floor(millis / 3_600_000);
  const minutes = Math.floor((millis % 3_600_000) / 60_000);
  const seconds = Math.floor((millis % 60_000) / 1000);
  const rest = millis % 1000;
  const pad = (value: number, width: number): string => String(value).padStart(width, "0");
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)},${pad(rest, 3)}`;
}

const SRT_LINE_CHARS = 42;

function wrapCueText(text: string): string {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (current.length > 0 && current.length + word.length + 1 > SRT_LINE_CHARS) {
      lines.push(current);
      current = word;
    } else {
      current = current.length === 0 ? word : `${current} ${word}`;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines.join("\n");
}

/** SubRip (.srt) subtitles with estimated cue timings. */
export function narrationSrt(
  artifact: NarrationArtifactInput,
  config: NarrationScriptConfig = {},
): string {
  const cues = narrationCues(artifact, config);
  if (cues.length === 0) return "";
  return `${cues
    .map(
      (cue, index) =>
        `${index + 1}\n${srtTimestamp(cue.startSeconds)} --> ${srtTimestamp(cue.endSeconds)}\n${wrapCueText(cue.text)}`,
    )
    .join("\n\n")}\n`;
}
