import { browserRoot, browserUserAgent, detectTauri, platformKindOf } from "./detect";
import type { PlatformKind, TauriInternals } from "./detect";
import { createNativeTextToSpeech } from "./speechNative";
import { createNativeSpeechRecognition } from "./speechNativeRecognition";
import type {
  EngineStatus,
  RecognitionSession,
  SpeechRecognitionPort,
  TextToSpeechPort,
} from "./speechTypes";
import { createWebSpeechRecognition } from "./speechWebRecognition";
import type { WebRecognitionEnvironment } from "./speechWebRecognition";
import { browserWebRecognitionEnvironment } from "./speechWebRecognitionEnv";
import { createWebTextToSpeech } from "./speechWebTts";
import type { WebTtsEnvironment } from "./speechWebTts";
import { browserWebTtsEnvironment } from "./speechWebTtsEnv";

/**
 * Engine selection with honest fallback: on Android (Tauri) the
 * native engine is probed first; if it reports unavailable, the
 * WebView's Web Speech API is tried and the status label names
 * whichever engine actually answered. Elsewhere the web engine is
 * used directly. The probe result is cached per port instance.
 */

export interface SpeechPortEnvironment {
  readonly platformKind: PlatformKind;
  readonly tauri: TauriInternals | null;
  readonly webTts: WebTtsEnvironment;
  readonly webRecognition: WebRecognitionEnvironment;
}

interface Chosen<T> {
  readonly port: T;
  readonly status: EngineStatus;
}

async function choose<T extends { status(): Promise<EngineStatus> }>(
  primary: T | null,
  fallback: T,
): Promise<Chosen<T>> {
  if (primary !== null) {
    const status = await primary.status();
    if (status.available) return { port: primary, status };
    const fallbackStatus = await fallback.status();
    if (fallbackStatus.available) return { port: fallback, status: fallbackStatus };
    return { port: primary, status };
  }
  return { port: fallback, status: await fallback.status() };
}

export function createTextToSpeech(env: SpeechPortEnvironment): TextToSpeechPort {
  const native =
    env.platformKind === "android" && env.tauri !== null
      ? createNativeTextToSpeech(env.tauri)
      : null;
  const web = createWebTextToSpeech(env.webTts);
  let chosen: Promise<Chosen<TextToSpeechPort>> | null = null;
  const resolve = (): Promise<Chosen<TextToSpeechPort>> => {
    chosen ??= choose(native, web);
    return chosen;
  };
  return {
    status: async () => (await resolve()).status,
    voices: async () => (await resolve()).port.voices(),
    speak: async (request) => (await resolve()).port.speak(request),
    pause: () => {
      void resolve().then(({ port }) => port.pause());
    },
    resume: () => {
      void resolve().then(({ port }) => port.resume());
    },
    stop: () => {
      // Stop both: a stale native utterance must not outlive a skip
      // even if the probe has not resolved yet.
      native?.stop();
      web.stop();
    },
  };
}

export function createSpeechRecognition(env: SpeechPortEnvironment): SpeechRecognitionPort {
  const native =
    env.platformKind === "android" && env.tauri !== null
      ? createNativeSpeechRecognition(env.tauri)
      : null;
  const web = createWebSpeechRecognition(env.webRecognition);
  let chosen: Promise<Chosen<SpeechRecognitionPort>> | null = null;
  const resolve = (): Promise<Chosen<SpeechRecognitionPort>> => {
    chosen ??= choose(native, web);
    return chosen;
  };
  return {
    status: async () => (await resolve()).status,
    start: (language, onEvent): RecognitionSession | null => {
      // Start is synchronous in the port; bridge the async probe with
      // a session that forwards once the engine is chosen.
      let inner: RecognitionSession | null = null;
      let stopped = false;
      void resolve().then(({ port, status }) => {
        if (stopped) return;
        if (!status.available) {
          onEvent({
            kind: "error",
            code: "unsupported",
            message: status.detail ?? status.label,
          });
          return;
        }
        inner = port.start(language, onEvent);
        if (inner === null) {
          onEvent({ kind: "error", code: "unsupported", message: status.label });
        }
      });
      return {
        stop: () => {
          stopped = true;
          inner?.stop();
        },
      };
    },
  };
}

function browserEnvironment(): SpeechPortEnvironment {
  const root = browserRoot();
  return {
    platformKind: platformKindOf(root, browserUserAgent()),
    tauri: detectTauri(root),
    webTts: browserWebTtsEnvironment(),
    webRecognition: browserWebRecognitionEnvironment(root),
  };
}

/** App-wide ports; detection re-runs per call like platform/index.ts. */
export function textToSpeech(): TextToSpeechPort {
  return createTextToSpeech(browserEnvironment());
}

export function speechRecognition(): SpeechRecognitionPort {
  return createSpeechRecognition(browserEnvironment());
}
