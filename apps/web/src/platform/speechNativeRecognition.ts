import { RECOGNITION_POLL_MS } from "./speechConfig";
import type { TauriInternals } from "./detect";
import {
  invokeSpeechCommand,
  isSpeechRecord,
  nativeSpeechCapabilities,
} from "./speechNativeBridge";
import { recognitionErrorFor } from "./speechWebRecognition";
import type { EngineStatus, RecognitionSession, SpeechRecognitionPort } from "./speechTypes";
import { availableStatus, unavailableStatus } from "./speechTypes";

/**
 * Android native dictation (SpeechRecognizer via the Kotlin plugin).
 * Interim transcripts are polled over IPC — this codebase's bridge
 * has no event channel — and final text is emitted as deltas to match
 * the web adapter's segment semantics.
 */

interface PollState {
  readonly state: string;
  readonly interim: string;
  readonly final: string;
  readonly errorCode: string | null;
  readonly message: string | null;
}

function parsePoll(value: unknown): PollState {
  if (!isSpeechRecord(value))
    return {
      state: "error",
      interim: "",
      final: "",
      errorCode: "unknown",
      message: "Malformed recognition state.",
    };
  return {
    state: typeof value["state"] === "string" ? value["state"] : "error",
    interim: typeof value["interim"] === "string" ? value["interim"] : "",
    final: typeof value["final"] === "string" ? value["final"] : "",
    errorCode: typeof value["errorCode"] === "string" ? value["errorCode"] : null,
    message: typeof value["message"] === "string" ? value["message"] : null,
  };
}

export function createNativeSpeechRecognition(internals: TauriInternals): SpeechRecognitionPort {
  return {
    status: async (): Promise<EngineStatus> => {
      try {
        const caps = await nativeSpeechCapabilities(internals);
        return caps.recognitionAvailable
          ? availableStatus("android-native", "Android dictation (native)", false)
          : unavailableStatus(
              "Android dictation unavailable",
              caps.detail ?? "No speech recognition service is available on this device.",
            );
      } catch (error) {
        return unavailableStatus(
          "Android dictation unavailable",
          error instanceof Error ? error.message : "Native speech bridge failed.",
        );
      }
    },
    start: (language, onEvent): RecognitionSession | null => {
      let stopped = false;
      let lastInterim = "";
      let emittedFinal = "";
      const emitFinalDelta = (final: string): void => {
        if (final.length > emittedFinal.length && final.startsWith(emittedFinal)) {
          onEvent({ kind: "final", transcript: final.slice(emittedFinal.length) });
          emittedFinal = final;
        }
      };
      const timer = setInterval(() => {
        void (async () => {
          if (stopped) return;
          try {
            const poll = parsePoll(
              await invokeSpeechCommand(internals, "speech_recognition_poll", {}),
            );
            if (stopped) return;
            emitFinalDelta(poll.final);
            if (poll.interim !== lastInterim) {
              lastInterim = poll.interim;
              onEvent({ kind: "interim", transcript: poll.interim });
            }
            if (poll.state === "error") {
              stopPolling();
              const mapped = recognitionErrorFor(poll.errorCode ?? "unknown");
              onEvent({
                kind: "error",
                code: mapped.code,
                message: poll.message ?? mapped.message,
              });
            } else if (poll.state === "ended") {
              stopPolling();
              onEvent({ kind: "ended" });
            }
          } catch {
            stopPolling();
            onEvent({ kind: "error", code: "unknown", message: "Dictation bridge failed." });
          }
        })();
      }, RECOGNITION_POLL_MS);
      const stopPolling = (): void => {
        stopped = true;
        clearInterval(timer);
      };
      void invokeSpeechCommand(internals, "speech_recognition_start", { language }).catch(
        (error: unknown) => {
          stopPolling();
          const message = error instanceof Error ? error.message : "Dictation failed to start.";
          const mapped = recognitionErrorFor(
            message.startsWith("permission-denied") ? "not-allowed" : "unknown",
          );
          onEvent({ kind: "error", code: mapped.code, message });
        },
      );
      return {
        stop: () => {
          stopPolling();
          void invokeSpeechCommand(internals, "speech_recognition_stop", {}).catch(() => undefined);
        },
      };
    },
  };
}
