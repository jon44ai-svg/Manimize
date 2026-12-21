import { MAX_UTTERANCE_CHARS, NARRATION_BASE_WORDS_PER_MINUTE } from "./speechConfig";

/**
 * Pure text shaping for narration: markdown -> speakable plain text,
 * sentence chunking for engines, and word-count timing estimates.
 * Shared by playback (artifact-ui/narrationPlayer.ts) and the script /
 * SRT export functions (artifact-ui/narrationScript.ts).
 */

/**
 * Strip markdown/TeX to what a TTS engine should say. Deliberately
 * conservative: code fences and display math are dropped (reading raw
 * TeX aloud is noise), inline math keeps its source words, links keep
 * their label, emphasis/heading/list markers are removed.
 */
export function markdownToSpokenText(markdown: string): string {
  const withoutBlocks = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\\\[[\s\S]*?\\\]/g, " ");
  const inline = withoutBlocks
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[*_~#>|]/g, " ")
    .replace(/^\s*[-+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "");
  return inline.replace(/\s+/g, " ").trim();
}

/** The script for a text block: explicit narration wins over markdown. */
export function spokenTextForBlock(block: {
  readonly markdown: string;
  readonly narration?: string;
}): string {
  const narration = block.narration?.trim() ?? "";
  return narration.length > 0 ? narration : markdownToSpokenText(block.markdown);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

/**
 * Estimated seconds to speak `text` at `wordsPerMinute` (already
 * rate-adjusted by the caller). Empty text takes no time.
 */
export function estimateSpeechSeconds(text: string, wordsPerMinute: number): number {
  const words = countWords(text);
  if (words === 0 || wordsPerMinute <= 0) return 0;
  return (words / wordsPerMinute) * 60;
}

/** Effective pace for a voice rate (rate 1 = baseline words/minute). */
export function wordsPerMinuteForRate(rate: number): number {
  return NARRATION_BASE_WORDS_PER_MINUTE * rate;
}

/**
 * Split into engine-sized chunks on sentence boundaries where possible,
 * hard-splitting overlong sentences on word boundaries. Order and
 * wording are preserved (chunks rejoin with single spaces).
 */
export function chunkForSpeech(text: string, maxChars: number = MAX_UTTERANCE_CHARS): string[] {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (trimmed.length === 0) return [];
  const sentences = trimmed.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) ?? [trimmed];
  const chunks: string[] = [];
  let current = "";
  const push = (piece: string): void => {
    if (piece.trim().length > 0) chunks.push(piece.trim());
  };
  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (piece.length > maxChars) {
      push(current);
      current = "";
      let rest = piece;
      while (rest.length > maxChars) {
        const cut = rest.lastIndexOf(" ", maxChars);
        const at = cut > 0 ? cut : maxChars;
        push(rest.slice(0, at));
        rest = rest.slice(at).trim();
      }
      current = rest;
    } else if (current.length + piece.length + 1 <= maxChars) {
      current = current.length === 0 ? piece : `${current} ${piece}`;
    } else {
      push(current);
      current = piece;
    }
  }
  push(current);
  return chunks;
}
