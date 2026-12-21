import { describe, expect, it } from "vitest";
import type { TauriInternals } from "./detect";
import { createNativeTextToSpeech } from "./speechNative";
import { createSpeechRecognition, createTextToSpeech } from "./speechPort";
import type { RecognitionEvent } from "./speechTypes";
import type { SynthesisLike, UtteranceLike } from "./speechWebTts";

function fakeWebTtsEnv() {
  const synthesis: SynthesisLike = {
    speak: () => undefined,
    cancel: () => undefined,
    pause: () => undefined,
    resume: () => undefined,
    getVoices: () => [{ name: "English Voice", lang: "en-US", default: true }],
    onvoiceschanged: null,
  };
  return {
    synthesis,
    createUtterance: (): UtteranceLike => ({
      lang: "",
      rate: 1,
      pitch: 1,
      voice: null,
      onend: null,
      onerror: null,
    }),
  };
}

describe("native adapter + composite fallback", () => {
  function fakeTauri(caps: {
    ttsAvailable: boolean;
    recognitionAvailable: boolean;
  }): TauriInternals {
    return {
      invoke: (command) => {
        if (command === "speech_capabilities") return Promise.resolve({ ...caps, detail: null });
        if (command === "speech_tts_speak") return Promise.resolve("finished");
        if (command === "speech_tts_voices")
          return Promise.resolve([
            { name: "Native He", lang: "he-IL", isDefault: true },
            { bogus: 1 },
          ]);
        return Promise.resolve(null);
      },
    };
  }

  it("native TTS speaks and lists validated voices", async () => {
    const tts = createNativeTextToSpeech(
      fakeTauri({ ttsAvailable: true, recognitionAvailable: true }),
    );
    expect((await tts.status()).kind).toBe("android-native");
    expect((await tts.status()).supportsPause).toBe(false);
    expect(await tts.voices()).toEqual([{ name: "Native He", lang: "he-IL", isDefault: true }]);
    expect(
      await tts.speak({ text: "hi", language: "en", voiceName: null, rate: 1, pitch: 1 }),
    ).toEqual({ kind: "finished" });
  });

  it("composite falls back to web when native unavailable, labels web", async () => {
    const env = fakeWebTtsEnv();
    const tts = createTextToSpeech({
      platformKind: "android",
      tauri: fakeTauri({ ttsAvailable: false, recognitionAvailable: false }),
      webTts: env,
      webRecognition: { createRecognition: () => null },
    });
    const status = await tts.status();
    expect(status.kind).toBe("web-speech");
    expect(status.available).toBe(true);
  });

  it("composite recognition explains when nothing is available", async () => {
    const port = createSpeechRecognition({
      platformKind: "web",
      tauri: null,
      webTts: { synthesis: null, createUtterance: () => null },
      webRecognition: { createRecognition: () => null },
    });
    expect((await port.status()).available).toBe(false);
    const events: RecognitionEvent[] = [];
    port.start("en-US", (event) => events.push(event));
    await Promise.resolve();
    await Promise.resolve();
    expect(events[0]?.kind).toBe("error");
  });
});
