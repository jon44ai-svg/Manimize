import { useCallback, useEffect, useState } from "react";
import { speechRecognition, textToSpeech } from "./speechPort";
import { browserSettingsStorage, loadVoiceSettings, saveVoiceSettings } from "./speechSettings";
import type {
  EngineStatus,
  SpeechRecognitionPort,
  SpeechVoice,
  TextToSpeechPort,
  VoiceSettings,
} from "./speechTypes";

/**
 * React binding for voice settings + engine status: loads persisted
 * settings once, probes both engines (labels shown verbatim in UI),
 * loads the voice list, and persists every change. Port instances are
 * created once per mount so speak/stop hit the same engine instance.
 * Two mounted hooks (narration panel + settings) each hold their own
 * copy; last writer wins in storage.
 */

export interface VoiceSettingsBinding {
  readonly settings: VoiceSettings;
  update(patch: Partial<VoiceSettings>): void;
  readonly tts: TextToSpeechPort;
  readonly recognition: SpeechRecognitionPort;
  readonly ttsStatus: EngineStatus | null;
  readonly recognitionStatus: EngineStatus | null;
  readonly voices: readonly SpeechVoice[];
}

export function useVoiceSettings(): VoiceSettingsBinding {
  const [settings, setSettings] = useState<VoiceSettings>(() =>
    loadVoiceSettings(browserSettingsStorage()),
  );
  const [ttsStatus, setTtsStatus] = useState<EngineStatus | null>(null);
  const [recognitionStatus, setRecognitionStatus] = useState<EngineStatus | null>(null);
  const [voices, setVoices] = useState<readonly SpeechVoice[]>([]);
  const [ports] = useState(() => ({
    tts: textToSpeech(),
    recognition: speechRecognition(),
  }));

  useEffect(() => {
    let live = true;
    void ports.tts.status().then((status) => {
      if (live) setTtsStatus(status);
    });
    void ports.recognition.status().then((status) => {
      if (live) setRecognitionStatus(status);
    });
    void ports.tts.voices().then((loaded) => {
      if (live) setVoices(loaded);
    });
    return () => {
      live = false;
    };
  }, [ports]);

  const update = useCallback((patch: Partial<VoiceSettings>): void => {
    setSettings((previous) => {
      const next = { ...previous, ...patch };
      saveVoiceSettings(browserSettingsStorage(), next);
      return next;
    });
  }, []);

  return {
    settings,
    update,
    tts: ports.tts,
    recognition: ports.recognition,
    ttsStatus,
    recognitionStatus,
    voices,
  };
}
