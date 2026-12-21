import { VOICES_LOAD_TIMEOUT_MS } from "./speechConfig";
import { chunkForSpeech } from "./speechText";
import { availableStatus, narrationLanguageTag, unavailableStatus } from "./speechTypes";
import type { SpeakOutcome, SpeakRequest, SpeechVoice, TextToSpeechPort } from "./speechTypes";

/**
 * Web Speech API (speechSynthesis) TTS adapter over an injected
 * structural surface (tests drive a fake; speechWebTtsEnv.ts wraps
 * the real globals). No speechSynthesis -> honestly unavailable.
 */

export interface VoiceLike {
  readonly name: string;
  readonly lang: string;
  readonly default: boolean;
}

export interface UtteranceLike {
  lang: string;
  rate: number;
  pitch: number;
  voice: VoiceLike | null;
  onend: (() => void) | null;
  onerror: ((error: string) => void) | null;
}

export interface SynthesisLike {
  speak(utterance: UtteranceLike): void;
  cancel(): void;
  pause(): void;
  resume(): void;
  getVoices(): readonly VoiceLike[];
  onvoiceschanged: (() => void) | null;
}

export interface WebTtsEnvironment {
  readonly synthesis: SynthesisLike | null;
  createUtterance(text: string): UtteranceLike | null;
}

const UNAVAILABLE = unavailableStatus(
  "No text-to-speech in this browser",
  "No speechSynthesis here. Use Chrome/Edge/Safari or the Android app; script export still works.",
);

export function createWebTextToSpeech(env: WebTtsEnvironment): TextToSpeechPort {
  let generation = 0;
  let settle: ((outcome: SpeakOutcome) => void) | null = null;

  const finish = (outcome: SpeakOutcome): void => {
    const pending = settle;
    settle = null;
    pending?.(outcome);
  };

  const loadVoices = async (): Promise<readonly VoiceLike[]> => {
    if (env.synthesis === null) return [];
    const synthesis = env.synthesis;
    const now = synthesis.getVoices();
    if (now.length > 0) return now;
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(synthesis.getVoices()), VOICES_LOAD_TIMEOUT_MS);
      synthesis.onvoiceschanged = () => {
        clearTimeout(timer);
        resolve(synthesis.getVoices());
      };
    });
  };

  return {
    status: () =>
      Promise.resolve(
        env.synthesis === null
          ? UNAVAILABLE
          : availableStatus("web-speech", "Browser text-to-speech (Web Speech API)", true),
      ),
    voices: async (): Promise<readonly SpeechVoice[]> =>
      (await loadVoices()).map((voice) => ({
        name: voice.name,
        lang: voice.lang,
        isDefault: voice.default,
      })),
    speak: async (request: SpeakRequest): Promise<SpeakOutcome> => {
      if (env.synthesis === null) return { kind: "error", message: UNAVAILABLE.label };
      const synthesis = env.synthesis;
      generation += 1;
      const mine = generation;
      finish({ kind: "cancelled" });
      synthesis.cancel();
      const chunks = chunkForSpeech(request.text);
      if (chunks.length === 0) return { kind: "finished" };
      const voices = await loadVoices();
      if (mine !== generation) return { kind: "cancelled" };
      const tag = narrationLanguageTag(request.language);
      const voice =
        voices.find((candidate) => candidate.name === request.voiceName) ??
        voices.find((candidate) => candidate.lang.toLowerCase().startsWith(request.language)) ??
        null;
      return new Promise<SpeakOutcome>((resolve) => {
        settle = resolve;
        let remaining = chunks.length;
        for (const chunk of chunks) {
          const utterance = env.createUtterance(chunk);
          if (utterance === null) {
            finish({ kind: "error", message: "SpeechSynthesisUtterance unavailable" });
            return;
          }
          utterance.lang = tag;
          utterance.rate = request.rate;
          utterance.pitch = request.pitch;
          utterance.voice = voice;
          utterance.onend = () => {
            if (mine !== generation) return;
            remaining -= 1;
            if (remaining === 0) finish({ kind: "finished" });
          };
          utterance.onerror = (error) => {
            if (mine !== generation) return;
            // cancel() surfaces as interrupted/canceled on some engines.
            finish(
              error === "interrupted" || error === "canceled"
                ? { kind: "cancelled" }
                : { kind: "error", message: `Text-to-speech error: ${error}` },
            );
          };
          synthesis.speak(utterance);
        }
      });
    },
    pause: () => env.synthesis?.pause(),
    resume: () => env.synthesis?.resume(),
    stop: () => {
      generation += 1;
      env.synthesis?.cancel();
      finish({ kind: "cancelled" });
    },
  };
}
