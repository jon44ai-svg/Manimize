/** Tunables for narration + speech recognition (config, not literals). */

/** localStorage key for persisted voice settings (no secrets). */
export const VOICE_SETTINGS_STORAGE_KEY = "manimize.voice-settings.v1";

/** Speaking rate bounds (1 = engine default); Web Speech allows 0.1–10. */
export const SPEECH_RATE = { min: 0.5, max: 2, step: 0.05, default: 1 } as const;
/** Pitch bounds (1 = engine default); Web Speech allows 0–2. */
export const SPEECH_PITCH = { min: 0.5, max: 1.5, step: 0.05, default: 1 } as const;

/**
 * Baseline narration pace at rate 1, used to estimate cue timing for
 * the exported script/SRT and diagram dwell sync. 150 wpm is a common
 * audiobook/TTS average; actual engines vary, so timings are labelled
 * estimates wherever they are shown.
 */
export const NARRATION_BASE_WORDS_PER_MINUTE = 150;

/** Seconds a diagram block holds during narration play-through. */
export const DIAGRAM_DWELL_SECONDS = { min: 0, max: 30, step: 1, default: 4 } as const;

/**
 * Max chars per utterance chunk. Desktop Chrome stalls/pauses long
 * utterances (~15s); sentence-sized chunks avoid that and make
 * skip/pause land sooner.
 */
export const MAX_UTTERANCE_CHARS = 180;

/** How long to wait for the async voice list before using what we have. */
export const VOICES_LOAD_TIMEOUT_MS = 1_500;

/** Native recognition interim-transcript poll cadence (IPC, no events). */
export const RECOGNITION_POLL_MS = 300;

/** Cap on one speak() text handed to the native engine (IPC guard). */
export const MAX_SPEAK_CHARS = 20_000;
