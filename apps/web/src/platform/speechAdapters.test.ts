import { describe, expect, it } from "vitest";
import type { RecognitionEvent } from "./speechTypes";
import { createWebSpeechRecognition } from "./speechWebRecognition";
import type { RecognitionLike } from "./speechWebRecognition";
import { createWebTextToSpeech } from "./speechWebTts";
import type { SynthesisLike, UtteranceLike } from "./speechWebTts";

function fakeSynthesis() {
  const spoken: UtteranceLike[] = [];
  const calls: string[] = [];
  const synthesis: SynthesisLike = {
    speak: (utterance) => void spoken.push(utterance),
    cancel: () => void calls.push("cancel"),
    pause: () => void calls.push("pause"),
    resume: () => void calls.push("resume"),
    getVoices: () => [
      { name: "English Voice", lang: "en-US", default: true },
      { name: "Hebrew Voice", lang: "he-IL", default: false },
    ],
    onvoiceschanged: null,
  };
  const env = {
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
  return { spoken, calls, env };
}

describe("web TTS adapter", () => {
  it("speaks chunks with language voice and resolves finished", async () => {
    const fake = fakeSynthesis();
    const tts = createWebTextToSpeech(fake.env);
    expect((await tts.status()).kind).toBe("web-speech");
    const outcome = tts.speak({
      text: "שלום עולם.",
      language: "he",
      voiceName: null,
      rate: 1.2,
      pitch: 1,
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(fake.spoken).toHaveLength(1);
    expect(fake.spoken[0]?.lang).toBe("he-IL");
    expect(fake.spoken[0]?.voice?.name).toBe("Hebrew Voice");
    fake.spoken[0]?.onend?.();
    expect(await outcome).toEqual({ kind: "finished" });
  });

  it("stop resolves cancelled; unavailable engine is honest", async () => {
    const fake = fakeSynthesis();
    const tts = createWebTextToSpeech(fake.env);
    const outcome = tts.speak({
      text: "Hello there.",
      language: "en",
      voiceName: null,
      rate: 1,
      pitch: 1,
    });
    await Promise.resolve();
    await Promise.resolve();
    tts.stop();
    expect(await outcome).toEqual({ kind: "cancelled" });
    const none = createWebTextToSpeech({ synthesis: null, createUtterance: () => null });
    expect((await none.status()).available).toBe(false);
    expect(
      (await none.speak({ text: "x", language: "en", voiceName: null, rate: 1, pitch: 1 })).kind,
    ).toBe("error");
  });
});

function fakeRecognition() {
  const instances: RecognitionLike[] = [];
  const env = {
    createRecognition: (): RecognitionLike => {
      const instance: RecognitionLike = {
        lang: "",
        continuous: false,
        interimResults: false,
        onresult: null,
        onerror: null,
        onend: null,
        start: () => undefined,
        stop: () => undefined,
      };
      instances.push(instance);
      return instance;
    },
  };
  return { instances, env };
}

describe("web recognition adapter", () => {
  it("streams interim/final and maps permission errors", () => {
    const fake = fakeRecognition();
    const port = createWebSpeechRecognition(fake.env);
    const events: RecognitionEvent[] = [];
    const session = port.start("he-IL", (event) => events.push(event));
    expect(session).not.toBeNull();
    const instance = fake.instances[0];
    expect(instance?.lang).toBe("he-IL");
    expect(instance?.interimResults).toBe(true);
    instance?.onresult?.([{ transcript: "שלום", isFinal: false }]);
    instance?.onresult?.([{ transcript: "שלום עולם", isFinal: true }]);
    instance?.onerror?.("not-allowed");
    expect(events).toEqual([
      { kind: "interim", transcript: "שלום" },
      { kind: "final", transcript: "שלום עולם" },
      { kind: "error", code: "permission-denied", message: expect.stringContaining("denied") },
    ]);
  });

  it("missing constructor reports unavailable and start returns null", async () => {
    const port = createWebSpeechRecognition({ createRecognition: () => null });
    expect((await port.status()).available).toBe(false);
    expect(port.start("en-US", () => undefined)).toBeNull();
  });
});
