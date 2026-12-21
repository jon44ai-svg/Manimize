import { useEffect, useRef, useState } from "react";
import { speechRecognition } from "./speechPort";
import { browserSettingsStorage, loadVoiceSettings, saveVoiceSettings } from "./speechSettings";
import {
  applyFinal,
  applyInterim,
  committedDraft,
  startTranscript,
  transcriptDraft,
} from "./speechTranscript";
import type { TranscriptState } from "./speechTranscript";
import type {
  EngineStatus,
  RecognitionLanguage,
  RecognitionSession,
  SpeechRecognitionPort,
} from "./speechTypes";

/**
 * Dictation state machine behind the composer mic button: interim +
 * final transcript streams into the draft (never sends), manual
 * editing mid-dictation stops it, unsupported/permission states are
 * surfaced verbatim.
 */

export interface MicButtonProps {
  readonly draft: string;
  onDraftChange(draft: string): void;
}

export function useDictation(props: MicButtonProps) {
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [language, setLanguage] = useState<RecognitionLanguage>(
    () => loadVoiceSettings(browserSettingsStorage()).recognitionLanguage,
  );
  const [port] = useState<SpeechRecognitionPort>(() => speechRecognition());
  const sessionRef = useRef<RecognitionSession | null>(null);
  const transcriptRef = useRef<TranscriptState | null>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const draftRef = useRef(props.draft);
  const onDraftChangeRef = useRef(props.onDraftChange);
  useEffect(() => {
    draftRef.current = props.draft;
    onDraftChangeRef.current = props.onDraftChange;
  }, [props.draft, props.onDraftChange]);

  useEffect(() => {
    let live = true;
    void port.status().then((loaded) => {
      if (live) setStatus(loaded);
    });
    return () => {
      live = false;
      sessionRef.current?.stop();
    };
  }, [port]);

  // Manual edit while dictating wins: stop, keep the user's text.
  useEffect(() => {
    if (listening && lastEmittedRef.current !== null && props.draft !== lastEmittedRef.current) {
      sessionRef.current?.stop();
      sessionRef.current = null;
      transcriptRef.current = null;
      lastEmittedRef.current = null;
      setListening(false);
      setMessage("Dictation stopped — you edited the text.");
    }
  }, [props.draft, listening]);

  const emitDraft = (text: string): void => {
    lastEmittedRef.current = text;
    onDraftChangeRef.current(text);
  };

  const stopDictation = (note: string | null): void => {
    sessionRef.current?.stop();
    sessionRef.current = null;
    if (transcriptRef.current !== null) emitDraft(committedDraft(transcriptRef.current));
    transcriptRef.current = null;
    lastEmittedRef.current = null;
    setListening(false);
    setMessage(note);
  };

  const startDictation = (): void => {
    if (status !== null && !status.available) {
      setMessage(status.detail ?? status.label);
      return;
    }
    transcriptRef.current = startTranscript(draftRef.current);
    const session = port.start(language, (event) => {
      const transcript = transcriptRef.current;
      if (transcript === null) return;
      switch (event.kind) {
        case "interim":
          transcriptRef.current = applyInterim(transcript, event.transcript);
          emitDraft(transcriptDraft(transcriptRef.current));
          break;
        case "final":
          transcriptRef.current = applyFinal(transcript, event.transcript);
          emitDraft(transcriptDraft(transcriptRef.current));
          break;
        case "error":
          stopDictation(event.message);
          break;
        case "ended":
          stopDictation(null);
          break;
      }
    });
    if (session === null || session === undefined) {
      transcriptRef.current = null;
      setMessage(status?.detail ?? "Dictation is unavailable here.");
      return;
    }
    sessionRef.current = session;
    setListening(true);
    setMessage(
      status?.kind === "web-speech"
        ? "Listening… browser dictation may send audio to the browser vendor's servers. Tap mic to stop; text is never sent automatically."
        : "Listening… tap mic to stop. Text is never sent automatically.",
    );
  };

  const changeLanguage = (next: RecognitionLanguage): void => {
    setLanguage(next);
    const settings = loadVoiceSettings(browserSettingsStorage());
    saveVoiceSettings(browserSettingsStorage(), { ...settings, recognitionLanguage: next });
  };

  return {
    status,
    listening,
    message,
    language,
    changeLanguage,
    toggle: () => (listening ? stopDictation(null) : startDictation()),
  };
}
