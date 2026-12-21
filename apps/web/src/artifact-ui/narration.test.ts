import { describe, expect, it } from "vitest";
import { DEFAULT_VOICE_SETTINGS } from "../platform/speechSettings";
import type { SpeakOutcome, SpeakRequest, TextToSpeechPort } from "../platform/speechTypes";
import { availableStatus } from "../platform/speechTypes";
import { createNarrationPlayer } from "./narrationPlayer";
import { narrationSteps } from "./narrationSteps";
import type { NarrationTimers } from "./narrationSteps";
import type { NarrationArtifactInput } from "./narrationScript";

const ARTIFACT: NarrationArtifactInput = {
  title: "Waves",
  blocks: [
    {
      kind: "text",
      id: "intro",
      markdown: "**ignored**",
      narration: "one two three four five six",
    },
    { kind: "diagram", id: "sine", title: "Sine wave" },
    { kind: "text", id: "end", markdown: "seven eight nine" },
  ],
};

function fakeTts(supportsPause: boolean) {
  const spoken: string[] = [];
  let pending: ((outcome: SpeakOutcome) => void) | null = null;
  const calls: string[] = [];
  const tts: TextToSpeechPort = {
    status: () =>
      Promise.resolve(
        availableStatus(supportsPause ? "web-speech" : "android-native", "fake", supportsPause),
      ),
    voices: () => Promise.resolve([]),
    speak: (request: SpeakRequest) => {
      spoken.push(request.text);
      return new Promise<SpeakOutcome>((resolve) => {
        pending = resolve;
      });
    },
    pause: () => void calls.push("pause"),
    resume: () => void calls.push("resume"),
    stop: () => {
      calls.push("stop");
      pending?.({ kind: "cancelled" });
      pending = null;
    },
  };
  return { tts, spoken, calls, finish: () => pending?.({ kind: "finished" }) };
}

function fakeTimers() {
  let now = 0;
  const timers = new Map<object, { at: number; callback: () => void }>();
  const impl: NarrationTimers = {
    schedule: (callback, ms) => {
      const key = {};
      timers.set(key, { at: now + ms, callback });
      return () => void timers.delete(key);
    },
    now: () => now,
  };
  const advance = (ms: number): void => {
    now += ms;
    for (const [key, timer] of [...timers]) {
      if (timer.at <= now) {
        timers.delete(key);
        timer.callback();
      }
    }
  };
  return { impl, advance };
}

const tick = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

describe("narration player", () => {
  it("plays text, dwells on diagram, finishes", async () => {
    const fake = fakeTts(true);
    const timers = fakeTimers();
    const player = createNarrationPlayer({
      tts: fake.tts,
      steps: narrationSteps(ARTIFACT),
      settings: () => DEFAULT_VOICE_SETTINGS,
      onState: () => undefined,
      timers: timers.impl,
    });
    player.play();
    await tick();
    expect(fake.spoken).toEqual(["one two three four five six"]);
    fake.finish();
    await tick();
    expect(player.state()).toEqual({ phase: "playing", index: 1 });
    timers.advance(4000);
    await tick();
    expect(fake.spoken[1]).toBe("seven eight nine");
    fake.finish();
    await tick();
    expect(player.state()).toEqual({ phase: "finished" });
  });

  it("pause/resume with engine pause; skip while playing", async () => {
    const fake = fakeTts(true);
    const player = createNarrationPlayer({
      tts: fake.tts,
      steps: narrationSteps(ARTIFACT),
      settings: () => DEFAULT_VOICE_SETTINGS,
      onState: () => undefined,
      timers: fakeTimers().impl,
    });
    player.play();
    await tick();
    player.pause();
    expect(player.state()).toEqual({ phase: "paused", index: 0 });
    expect(fake.calls).toContain("pause");
    player.resume();
    expect(fake.calls).toContain("resume");
    player.next();
    expect(player.state()).toEqual({ phase: "playing", index: 1 });
    player.previous();
    expect(player.state()).toEqual({ phase: "playing", index: 0 });
    player.stop();
    expect(player.state()).toEqual({ phase: "idle" });
  });

  it("no-pause engine: pause stops, resume restarts the block", async () => {
    const fake = fakeTts(false);
    const player = createNarrationPlayer({
      tts: fake.tts,
      steps: narrationSteps(ARTIFACT),
      settings: () => DEFAULT_VOICE_SETTINGS,
      onState: () => undefined,
      timers: fakeTimers().impl,
    });
    player.play();
    await tick();
    player.pause();
    expect(player.state()).toEqual({ phase: "paused", index: 0 });
    player.resume();
    await tick();
    expect(fake.spoken).toEqual(["one two three four five six", "one two three four five six"]);
    player.next();
    player.next();
    await tick();
    player.next();
    expect(player.state()).toEqual({ phase: "finished" });
  });
});
