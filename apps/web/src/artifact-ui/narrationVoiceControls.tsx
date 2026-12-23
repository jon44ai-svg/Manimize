import { DIAGRAM_DWELL_SECONDS, SPEECH_PITCH, SPEECH_RATE } from "../platform/speechConfig";
import { Picker } from "../ui/controls";
import type {
  EngineStatus,
  NarrationLanguage,
  SpeechVoice,
  VoiceSettings,
} from "../platform/speechTypes";

/**
 * Voice controls shared by the narration panel and Settings: engine
 * label (honest availability), language en/he, voice picker filtered
 * to the language, rate/pitch, diagram dwell. Changes persist via
 * the caller's update() (useVoiceSettings).
 */

export interface NarrationVoiceControlsProps {
  readonly settings: VoiceSettings;
  update(patch: Partial<VoiceSettings>): void;
  readonly voices: readonly SpeechVoice[];
  readonly status: EngineStatus | null;
  /** Testid prefix; panel and settings can both be mounted. */
  readonly idPrefix?: string;
}

export function NarrationVoiceControls(props: NarrationVoiceControlsProps) {
  const { settings, status } = props;
  const prefix = props.idPrefix ?? "narration";
  const languageVoices = props.voices.filter((voice) =>
    voice.lang.toLowerCase().startsWith(settings.language),
  );
  const noVoiceForLanguage =
    status?.available === true && props.voices.length > 0 && languageVoices.length === 0;
  return (
    <div className="narration-voice-controls">
      <p className="narration-engine" data-testid={`${prefix}-engine`}>
        {status === null ? "Checking speech engine…" : status.label}
        {status !== null && !status.available && status.detail !== null
          ? ` — ${status.detail}`
          : ""}
        {status?.available === true && !status.supportsPause
          ? " (no pause on this engine: pause stops, resume restarts the block)"
          : ""}
      </p>
      {noVoiceForLanguage && (
        <p className="narration-warning" data-testid={`${prefix}-no-voice`}>
          No {settings.language === "he" ? "Hebrew" : "English"} voice is installed on this device;
          narration may use a wrong-language voice or stay silent. Install a voice in system
          text-to-speech settings.
        </p>
      )}
      <div className="narration-field">
        Language
        <Picker
          testId={`${prefix}-language`}
          ariaLabel="Narration language"
          value={settings.language}
          options={[
            { value: "en", label: "English" },
            { value: "he", label: "עברית (Hebrew)" },
          ]}
          onChange={(value) => {
            const language: NarrationLanguage = value === "he" ? "he" : "en";
            props.update({ language, voiceName: null });
          }}
        />
      </div>
      <div className="narration-field">
        Voice
        <Picker
          testId={`${prefix}-voice`}
          ariaLabel="Narration voice"
          value={settings.voiceName ?? ""}
          options={[
            { value: "", label: "Engine default" },
            ...languageVoices.map((voice) => ({
              value: voice.name,
              label: `${voice.name} (${voice.lang})`,
            })),
          ]}
          onChange={(value) => props.update({ voiceName: value === "" ? null : value })}
        />
      </div>
      <label>
        Rate {settings.rate.toFixed(2)}×
        <input
          type="range"
          data-testid={`${prefix}-rate`}
          min={SPEECH_RATE.min}
          max={SPEECH_RATE.max}
          step={SPEECH_RATE.step}
          value={settings.rate}
          onChange={(event) => props.update({ rate: Number(event.target.value) })}
        />
      </label>
      <label>
        Pitch {settings.pitch.toFixed(2)}
        <input
          type="range"
          data-testid={`${prefix}-pitch`}
          min={SPEECH_PITCH.min}
          max={SPEECH_PITCH.max}
          step={SPEECH_PITCH.step}
          value={settings.pitch}
          onChange={(event) => props.update({ pitch: Number(event.target.value) })}
        />
      </label>
      <label>
        Diagram dwell {settings.diagramDwellSeconds}s
        <input
          type="range"
          data-testid={`${prefix}-dwell`}
          min={DIAGRAM_DWELL_SECONDS.min}
          max={DIAGRAM_DWELL_SECONDS.max}
          step={DIAGRAM_DWELL_SECONDS.step}
          value={settings.diagramDwellSeconds}
          onChange={(event) => props.update({ diagramDwellSeconds: Number(event.target.value) })}
        />
      </label>
    </div>
  );
}
