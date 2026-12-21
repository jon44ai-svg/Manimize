import { describe, expect, it } from "vitest";
import {
  DEFAULT_VOICE_SETTINGS,
  loadVoiceSettings,
  parseVoiceSettings,
  saveVoiceSettings,
} from "./speechSettings";
import type { SettingsStorage } from "./speechSettings";
import {
  chunkForSpeech,
  estimateSpeechSeconds,
  markdownToSpokenText,
  spokenTextForBlock,
} from "./speechText";
import {
  applyFinal,
  applyInterim,
  committedDraft,
  startTranscript,
  transcriptDraft,
} from "./speechTranscript";

describe("voice settings", () => {
  it("defaults on garbage, clamps ranges, keeps he", () => {
    expect(parseVoiceSettings(null)).toEqual(DEFAULT_VOICE_SETTINGS);
    expect(parseVoiceSettings("x")).toEqual(DEFAULT_VOICE_SETTINGS);
    const parsed = parseVoiceSettings({
      language: "he",
      rate: 99,
      pitch: 0,
      voiceName: "",
      recognitionLanguage: "he-IL",
      diagramDwellSeconds: -3,
    });
    expect(parsed).toEqual({
      language: "he",
      voiceName: null,
      rate: 2,
      pitch: 0.5,
      recognitionLanguage: "he-IL",
      diagramDwellSeconds: 0,
    });
  });

  it("round-trips through storage; corrupt JSON falls back", () => {
    const map = new Map<string, string>();
    const storage: SettingsStorage = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => void map.set(key, value),
    };
    const settings = { ...DEFAULT_VOICE_SETTINGS, language: "he" as const, rate: 1.25 };
    expect(saveVoiceSettings(storage, settings)).toBe(true);
    expect(loadVoiceSettings(storage)).toEqual(settings);
    map.set("manimize.voice-settings.v1", "{nope");
    expect(loadVoiceSettings(storage)).toEqual(DEFAULT_VOICE_SETTINGS);
    expect(saveVoiceSettings(null, settings)).toBe(false);
  });
});

describe("spoken text", () => {
  it("strips markdown, code fences and display math", () => {
    const md =
      "# Title\n\nSome **bold** $x^2$ and [a link](https://x.y).\n\n```ts\ncode()\n```\n\n$$\\int_0^1$$\n\n- item one";
    expect(markdownToSpokenText(md)).toBe("Title Some bold x^2 and a link. item one");
  });

  it("narration field wins over markdown; blank narration falls back", () => {
    expect(spokenTextForBlock({ markdown: "**hi**", narration: "Say this." })).toBe("Say this.");
    expect(spokenTextForBlock({ markdown: "**hi**", narration: "  " })).toBe("hi");
    expect(spokenTextForBlock({ markdown: "**hi**" })).toBe("hi");
  });

  it("estimates duration from words per minute", () => {
    expect(estimateSpeechSeconds("one two three four five six seven eight nine ten", 60)).toBe(10);
    expect(estimateSpeechSeconds("", 150)).toBe(0);
  });

  it("chunks on sentences and hard-splits long ones", () => {
    expect(chunkForSpeech("One. Two! Three?", 12)).toEqual(["One. Two!", "Three?"]);
    const long = chunkForSpeech("word ".repeat(30).trim(), 50);
    expect(long.every((chunk) => chunk.length <= 50)).toBe(true);
    expect(long.join(" ")).toBe("word ".repeat(30).trim());
    expect(chunkForSpeech("   ")).toEqual([]);
  });
});

describe("transcript merge", () => {
  it("interim shows after base+finals, final commits and clears interim", () => {
    let state = startTranscript("Draft:");
    state = applyInterim(state, "hello wor");
    expect(transcriptDraft(state)).toBe("Draft: hello wor");
    expect(committedDraft(state)).toBe("Draft:");
    state = applyFinal(state, "hello world");
    state = applyInterim(state, "again");
    expect(transcriptDraft(state)).toBe("Draft: hello world again");
    state = applyFinal(state, "again please");
    expect(committedDraft(state)).toBe("Draft: hello world again please");
  });

  it("empty base and blank segments add no stray spaces", () => {
    let state = startTranscript("");
    state = applyFinal(state, "  ");
    state = applyInterim(state, "שלום");
    expect(transcriptDraft(state)).toBe("שלום");
  });
});
