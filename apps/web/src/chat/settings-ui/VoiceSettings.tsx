import { NarrationVoiceControls } from "../../artifact-ui/narrationVoiceControls";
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
      <label className="settings-field">
        Dictation language
        <select
          data-testid="dictation-language"
          value={settings.recognitionLanguage}
          onChange={(event) => {
            const recognitionLanguage: RecognitionLanguage =
              event.target.value === "he-IL" ? "he-IL" : "en-US";
            voice.update({ recognitionLanguage });
          }}
        >
          <option value="en-US">English (US)</option>
          <option value="he-IL">עברית (Hebrew)</option>
        </select>
      </label>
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
