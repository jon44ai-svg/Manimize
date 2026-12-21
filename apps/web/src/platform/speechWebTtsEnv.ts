import type { UtteranceLike, WebTtsEnvironment } from "./speechWebTts";

/**
 * Real browser globals wrapped into the adapter's structural surface.
 * The wrapper utterance mirrors fields into the real
 * SpeechSynthesisUtterance at speak() time (the adapter sets fields,
 * then immediately speaks). Absent API -> null synthesis, which the
 * adapter reports as unavailable instead of faking playback.
 */

/** Real browser globals, wrapped; nulls when the API is absent. */
export function browserWebTtsEnvironment(): WebTtsEnvironment {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { synthesis: null, createUtterance: () => null };
  }
  const synthesis = window.speechSynthesis;
  const voiceByName = (name: string): SpeechSynthesisVoice | null =>
    synthesis.getVoices().find((voice) => voice.name === name) ?? null;
  return {
    synthesis: {
      speak: (utterance) => {
        pendingSync.get(utterance)?.();
        const real = realUtterances.get(utterance);
        if (real !== undefined) synthesis.speak(real);
      },
      cancel: () => synthesis.cancel(),
      pause: () => synthesis.pause(),
      resume: () => synthesis.resume(),
      getVoices: () => synthesis.getVoices(),
      set onvoiceschanged(handler: (() => void) | null) {
        synthesis.onvoiceschanged = handler;
      },
      get onvoiceschanged(): (() => void) | null {
        const handler = synthesis.onvoiceschanged;
        return handler === null ? null : () => handler.call(synthesis, new Event("voiceschanged"));
      },
    },
    createUtterance: (text) => {
      if (typeof SpeechSynthesisUtterance === "undefined") return null;
      const real = new SpeechSynthesisUtterance(text);
      const wrapper: UtteranceLike = {
        lang: real.lang,
        rate: real.rate,
        pitch: real.pitch,
        voice: null,
        onend: null,
        onerror: null,
      };
      // Fields are mirrored into `real` by pendingSync at speak().
      realUtterances.set(wrapper, real);
      pendingSync.set(wrapper, () => {
        real.lang = wrapper.lang;
        real.rate = wrapper.rate;
        real.pitch = wrapper.pitch;
        real.voice = wrapper.voice === null ? null : voiceByName(wrapper.voice.name);
        real.onend = wrapper.onend;
        const onError = wrapper.onerror;
        real.onerror = onError === null ? null : (event) => onError(event.error);
      });
      return wrapper;
    },
  };
}

const realUtterances = new WeakMap<UtteranceLike, SpeechSynthesisUtterance>();
const pendingSync = new WeakMap<UtteranceLike, () => void>();
