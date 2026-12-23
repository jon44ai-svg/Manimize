import { Picker } from "../ui/controls";
import { useDictation } from "./speechMicHook";
import type { MicButtonProps } from "./speechMicHook";
import type { RecognitionLanguage } from "./speechTypes";

/**
 * Composer mic button (wave 4): dictation streams into the draft for
 * editing — it NEVER sends. Unsupported engines explain themselves
 * on tap instead of pretending to listen.
 */

export function MicButton(props: MicButtonProps) {
  const dictation = useDictation(props);
  const { listening, message, status } = dictation;
  return (
    <span className="chat-mic">
      <button
        type="button"
        data-testid="composer-mic"
        aria-pressed={listening}
        aria-label={listening ? "Stop dictation" : "Dictate prompt"}
        title={status?.label ?? "Dictate prompt"}
        onClick={dictation.toggle}
      >
        {listening ? "⏹" : "🎙"}
      </button>
      <Picker
        testId="composer-mic-language"
        ariaLabel="Dictation language"
        value={dictation.language}
        options={[
          { value: "en-US", label: "EN" },
          { value: "he-IL", label: "עב" },
        ]}
        onChange={(value) => {
          const next: RecognitionLanguage = value === "he-IL" ? "he-IL" : "en-US";
          dictation.changeLanguage(next);
        }}
      />
      {message !== null && (
        <span className="chat-mic-message" data-testid="composer-mic-message" role="status">
          {message}
        </span>
      )}
    </span>
  );
}
