/**
 * Pure transcript merging for composer dictation. The composer draft
 * at mic-start is the immutable base; final segments accumulate after
 * it and the interim hypothesis is shown (but not committed) after
 * that. Nothing here sends: the merged text is an editable draft.
 */

export interface TranscriptState {
  /** Draft text when dictation started; never rewritten by dictation. */
  readonly base: string;
  /** Committed final segments, in order. */
  readonly finals: readonly string[];
  /** Current interim hypothesis ("" when none). */
  readonly interim: string;
}

export function startTranscript(base: string): TranscriptState {
  return { base, finals: [], interim: "" };
}

export function applyInterim(state: TranscriptState, transcript: string): TranscriptState {
  return { ...state, interim: transcript.trim() };
}

export function applyFinal(state: TranscriptState, transcript: string): TranscriptState {
  const segment = transcript.trim();
  return {
    ...state,
    finals: segment.length === 0 ? state.finals : [...state.finals, segment],
    interim: "",
  };
}

function joinParts(parts: readonly string[]): string {
  let joined = "";
  for (const part of parts) {
    if (part.length === 0) continue;
    if (joined.length === 0) joined = part;
    else joined = /\s$/.test(joined) ? joined + part : `${joined} ${part}`;
  }
  return joined;
}

/** Draft text to display: base + finals + interim hypothesis. */
export function transcriptDraft(state: TranscriptState): string {
  return joinParts([state.base, ...state.finals, state.interim]);
}

/** Draft text with the interim hypothesis dropped (on stop/error). */
export function committedDraft(state: TranscriptState): string {
  return joinParts([state.base, ...state.finals]);
}
