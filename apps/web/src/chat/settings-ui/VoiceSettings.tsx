import { NarrationVoiceControls } from "../../artifact-ui/narrationVoiceControls";
import { Picker } from "../../ui/controls";
import { useVoiceSettings } from "../../platform/speechSettingsHook";
import type { RecognitionLanguage } from "../../platform/speechTypes";

/**
 * Settings → Voice: narration voice/rate/pitch/language (shared
 * controls with the narration panel) plus dictation language and
 * honest engine availability for both directions. Persisted
 * per-device in localStorage; never synced, no secrets.
 */

export function VoiceSettings() {
  const voice = useVoiceSettings();
  const { settings, recognitionStatus } = voice;
  return (
    <fieldset className="settings-group" data-testid="voice-settings">
      <legend>Voice</legend>
      <NarrationVoiceControls
        settings={settings}
        update={voice.update}
        voices={voice.voices}
        status={voice.ttsStatus}
        idPrefix="voice"
      />
      <div className="settings-field">
        Dictation language
        <Picker
          testId="dictation-language"
          ariaLabel="Dictation language"
          value={settings.recognitionLanguage}
          options={[
            { value: "en-US", label: "English (US)" },
            { value: "he-IL", label: "עברית (Hebrew)" },
          ]}
          onChange={(value) => {
            const recognitionLanguage: RecognitionLanguage = value === "he-IL" ? "he-IL" : "en-US";
            voice.update({ recognitionLanguage });
          }}
        />
      </div>
      <p className="settings-warning" data-testid="dictation-engine">
        {recognitionStatus === null
          ? "Checking dictation engine…"
          : recognitionStatus.available
            ? `${recognitionStatus.label}. Dictated text lands in the composer for editing — it is never sent automatically.`
            : `${recognitionStatus.label}. ${recognitionStatus.detail ?? ""}`}
      </p>
    </fieldset>
  );
}
