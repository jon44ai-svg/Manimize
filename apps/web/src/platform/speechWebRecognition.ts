import type {
  EngineStatus,
  RecognitionErrorCode,
  RecognitionEvent,
  RecognitionLanguage,
  RecognitionSession,
  SpeechRecognitionPort,
} from "./speechTypes";
import { availableStatus, unavailableStatus } from "./speechTypes";

/**
 * Web SpeechRecognition adapter (Chrome/Edge; Safari 14.1+ prefixed).
 * Firefox and most Android WebViews expose neither constructor — that
 * reports unavailable with the reason, and the mic button explains
 * instead of pretending to listen. Recognition is server-backed in
 * Chrome: audio leaves the device, which the UI/docs state plainly.
 */

export interface RecognitionResultLike {
  readonly transcript: string;
  readonly isFinal: boolean;
}

export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((results: readonly RecognitionResultLike[]) => void) | null;
  onerror: ((code: string) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export interface WebRecognitionEnvironment {
  createRecognition(): RecognitionLike | null;
}

const UNAVAILABLE = unavailableStatus(
  "Dictation unavailable in this browser",
  "This browser/WebView has no SpeechRecognition (Firefox and most Android WebViews don't). Use Chrome/Edge, or the Android app's native dictation.",
);

export function recognitionErrorFor(code: string): { code: RecognitionErrorCode; message: string } {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return {
        code: "permission-denied",
        message: "Microphone permission was denied. Allow microphone access to dictate.",
      };
    case "network":
      return { code: "network", message: "Dictation needs a network connection in this browser." };
    case "no-speech":
      return { code: "no-speech", message: "No speech was heard." };
    case "aborted":
      return { code: "aborted", message: "Dictation stopped." };
    default:
      return { code: "unknown", message: `Dictation error: ${code}` };
  }
}

export function createWebSpeechRecognition(env: WebRecognitionEnvironment): SpeechRecognitionPort {
  return {
    status: (): Promise<EngineStatus> =>
      Promise.resolve(
        env.createRecognition() === null
          ? UNAVAILABLE
          : availableStatus("web-speech", "Browser dictation (Web Speech API)", false),
      ),
    start: (
      language: RecognitionLanguage,
      onEvent: (event: RecognitionEvent) => void,
    ): RecognitionSession | null => {
      const recognition = env.createRecognition();
      if (recognition === null) return null;
      let stopped = false;
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (results) => {
        for (const result of results) {
          onEvent(
            result.isFinal
              ? { kind: "final", transcript: result.transcript }
              : { kind: "interim", transcript: result.transcript },
          );
        }
      };
      recognition.onerror = (code) => {
        const mapped = recognitionErrorFor(code);
        onEvent({ kind: "error", code: mapped.code, message: mapped.message });
      };
      recognition.onend = () => {
        if (!stopped) onEvent({ kind: "ended" });
      };
      try {
        recognition.start();
      } catch {
        onEvent({ kind: "error", code: "unknown", message: "Dictation failed to start." });
        return null;
      }
      return {
        stop: () => {
          stopped = true;
          try {
            recognition.stop();
          } catch {
            // Already ended; the ended/error event already fired.
          }
        },
      };
    },
  };
}
