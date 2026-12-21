import { MAX_SPEAK_CHARS } from "./speechConfig";
import type { TauriInternals } from "./detect";
import {
  invokeSpeechCommand,
  isSpeechRecord,
  nativeSpeechCapabilities,
} from "./speechNativeBridge";
import type {
  EngineStatus,
  SpeakOutcome,
  SpeakRequest,
  SpeechVoice,
  TextToSpeechPort,
} from "./speechTypes";
import { availableStatus, narrationLanguageTag, unavailableStatus } from "./speechTypes";

/**
 * Android native speech via Rust commands (apps/desktop/src-tauri
 * `speech` module -> Kotlin plugin: TextToSpeech + SpeechRecognizer).
 * Android TextToSpeech cannot pause: status says so and the player
 * restarts the current block on resume.
 */

function parseVoices(value: unknown): readonly SpeechVoice[] {
  if (!Array.isArray(value)) return [];
  const voices: SpeechVoice[] = [];
  for (const entry of value) {
    if (
      isSpeechRecord(entry) &&
      typeof entry["name"] === "string" &&
      typeof entry["lang"] === "string"
    ) {
      voices.push({
        name: entry["name"],
        lang: entry["lang"],
        isDefault: entry["isDefault"] === true,
      });
    }
  }
  return voices;
}

export function createNativeTextToSpeech(internals: TauriInternals): TextToSpeechPort {
  return {
    status: async (): Promise<EngineStatus> => {
      try {
        const caps = await nativeSpeechCapabilities(internals);
        return caps.ttsAvailable
          ? availableStatus("android-native", "Android text-to-speech (native)", false)
          : unavailableStatus(
              "Android text-to-speech unavailable",
              caps.detail ?? "No Android TTS engine is installed/enabled on this device.",
            );
      } catch (error) {
        return unavailableStatus(
          "Android text-to-speech unavailable",
          error instanceof Error ? error.message : "Native speech bridge failed.",
        );
      }
    },
    voices: async () => {
      try {
        return parseVoices(await invokeSpeechCommand(internals, "speech_tts_voices", {}));
      } catch {
        return [];
      }
    },
    speak: async (request: SpeakRequest): Promise<SpeakOutcome> => {
      try {
        const result = await invokeSpeechCommand(internals, "speech_tts_speak", {
          text: request.text.slice(0, MAX_SPEAK_CHARS),
          language: narrationLanguageTag(request.language),
          voiceName: request.voiceName,
          rate: request.rate,
          pitch: request.pitch,
        });
        return result === "cancelled" ? { kind: "cancelled" } : { kind: "finished" };
      } catch (error) {
        return {
          kind: "error",
          message: error instanceof Error ? error.message : "Android text-to-speech failed.",
        };
      }
    },
    // No native pause exists; the player stops + restarts the block.
    pause: () => undefined,
    resume: () => undefined,
    stop: () => {
      void invokeSpeechCommand(internals, "speech_tts_stop", {}).catch(() => undefined);
    },
  };
}
