import {
  DIAGRAM_DWELL_SECONDS,
  SPEECH_PITCH,
  SPEECH_RATE,
  VOICE_SETTINGS_STORAGE_KEY,
} from "./speechConfig";
import type { NarrationLanguage, RecognitionLanguage, VoiceSettings } from "./speechTypes";

/**
 * Voice settings persistence: one localStorage JSON blob, parsed from
 * `unknown` field by field (no casts) so a corrupt/hand-edited value
 * degrades to defaults instead of crashing narration. Storage is
 * injected for tests; the browser default is localStorage, matching
 * the composer-draft pattern. Settings are per-device, never synced,
 * and contain no secrets.
 */

export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  language: "en",
  voiceName: null,
  rate: SPEECH_RATE.default,
  pitch: SPEECH_PITCH.default,
  recognitionLanguage: "en-US",
  diagramDwellSeconds: DIAGRAM_DWELL_SECONDS.default,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function numberOr(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

function languageOr(value: unknown): NarrationLanguage {
  return value === "he" ? "he" : "en";
}

function recognitionLanguageOr(value: unknown): RecognitionLanguage {
  return value === "he-IL" ? "he-IL" : "en-US";
}

/** Normalize unknown input into valid settings (defaults + clamps). */
export function parseVoiceSettings(input: unknown): VoiceSettings {
  if (typeof input !== "object" || input === null) return DEFAULT_VOICE_SETTINGS;
  const record: Readonly<Record<string, unknown>> = { ...input };
  const voiceName = record["voiceName"];
  return {
    language: languageOr(record["language"]),
    voiceName: typeof voiceName === "string" && voiceName.length > 0 ? voiceName : null,
    rate: numberOr(record["rate"], SPEECH_RATE.default, SPEECH_RATE.min, SPEECH_RATE.max),
    pitch: numberOr(record["pitch"], SPEECH_PITCH.default, SPEECH_PITCH.min, SPEECH_PITCH.max),
    recognitionLanguage: recognitionLanguageOr(record["recognitionLanguage"]),
    diagramDwellSeconds: numberOr(
      record["diagramDwellSeconds"],
      DIAGRAM_DWELL_SECONDS.default,
      DIAGRAM_DWELL_SECONDS.min,
      DIAGRAM_DWELL_SECONDS.max,
    ),
  };
}

export function browserSettingsStorage(): SettingsStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadVoiceSettings(storage: SettingsStorage | null): VoiceSettings {
  if (storage === null) return DEFAULT_VOICE_SETTINGS;
  try {
    const raw = storage.getItem(VOICE_SETTINGS_STORAGE_KEY);
    return raw === null ? DEFAULT_VOICE_SETTINGS : parseVoiceSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_VOICE_SETTINGS;
  }
}

/** Persist; returns false when storage is unavailable/full (UI can say so). */
export function saveVoiceSettings(
  storage: SettingsStorage | null,
  settings: VoiceSettings,
): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
