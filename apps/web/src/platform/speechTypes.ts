/**
 * Speech ports (wave 4): text-to-speech for narration play-through and
 * speech recognition for composer dictation. Adapters: Web Speech API
 * (speechWeb*.ts), Android native via Tauri plugin commands
 * (speechNative.ts), composed with honest fallback in speechPort.ts.
 * The UI always shows which engine is active; nothing here fakes
 * availability (docs/NARRATION-SPEECH.md).
 */

export type NarrationLanguage = "en" | "he";
export type RecognitionLanguage = "en-US" | "he-IL";

export const NARRATION_LANGUAGES: readonly NarrationLanguage[] = ["en", "he"];
export const RECOGNITION_LANGUAGES: readonly RecognitionLanguage[] = ["en-US", "he-IL"];

/** BCP-47 tag handed to engines for a narration language. */
export function narrationLanguageTag(language: NarrationLanguage): RecognitionLanguage {
  return language === "he" ? "he-IL" : "en-US";
}

export interface VoiceSettings {
  readonly language: NarrationLanguage;
  /** Engine voice name, or null for the engine default for `language`. */
  readonly voiceName: string | null;
  readonly rate: number;
  readonly pitch: number;
  readonly recognitionLanguage: RecognitionLanguage;
  readonly diagramDwellSeconds: number;
}

export type SpeechEngineKind = "android-native" | "web-speech" | "unavailable";

export interface EngineStatus {
  readonly kind: SpeechEngineKind;
  /** Short human label, e.g. "Android text-to-speech". */
  readonly label: string;
  readonly available: boolean;
  /** Why unavailable / caveat, shown verbatim in the UI; null if none. */
  readonly detail: string | null;
  /** Android TextToSpeech has no pause; the player restarts the block. */
  readonly supportsPause: boolean;
}

export interface SpeechVoice {
  readonly name: string;
  readonly lang: string;
  readonly isDefault: boolean;
}

export interface SpeakRequest {
  readonly text: string;
  readonly language: NarrationLanguage;
  readonly voiceName: string | null;
  readonly rate: number;
  readonly pitch: number;
}

export type SpeakOutcome =
  | { readonly kind: "finished" }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly message: string };

export interface TextToSpeechPort {
  status(): Promise<EngineStatus>;
  voices(): Promise<readonly SpeechVoice[]>;
  /** Speak one block; resolves when done/cancelled/failed. Never rejects. */
  speak(request: SpeakRequest): Promise<SpeakOutcome>;
  pause(): void;
  resume(): void;
  /** Cancel current speech; a pending speak() resolves "cancelled". */
  stop(): void;
}

export type RecognitionErrorCode =
  | "permission-denied"
  | "unsupported"
  | "network"
  | "no-speech"
  | "aborted"
  | "unknown";

export type RecognitionEvent =
  | { readonly kind: "interim"; readonly transcript: string }
  | { readonly kind: "final"; readonly transcript: string }
  | { readonly kind: "error"; readonly code: RecognitionErrorCode; readonly message: string }
  | { readonly kind: "ended" };

export interface RecognitionSession {
  stop(): void;
}

export interface SpeechRecognitionPort {
  status(): Promise<EngineStatus>;
  /**
   * Start dictation; interim/final events stream to `onEvent` until
   * stop() or an error/ended event. Returns null when the engine is
   * unavailable (status() explains why). Never auto-sends anything:
   * the composer owns the transcript.
   */
  start(
    language: RecognitionLanguage,
    onEvent: (event: RecognitionEvent) => void,
  ): RecognitionSession | null;
}

export function availableStatus(
  kind: Exclude<SpeechEngineKind, "unavailable">,
  label: string,
  supportsPause: boolean,
): EngineStatus {
  return { kind, label, available: true, detail: null, supportsPause };
}

export function unavailableStatus(label: string, detail: string): EngineStatus {
  return { kind: "unavailable", label, available: false, detail, supportsPause: false };
}
