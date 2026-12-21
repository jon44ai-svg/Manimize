import { useEffect, useMemo, useRef, useState } from "react";
import { useVoiceSettings } from "../platform/speechSettingsHook";
import type { VoiceSettingsBinding } from "../platform/speechSettingsHook";
import type { Artifact } from "./artifactAdapter";
import { createNarrationPlayer } from "./narrationPlayer";
import { narrationSteps } from "./narrationSteps";
import type { NarrationPlayer, NarrationPlayerState } from "./narrationSteps";

/**
 * Binds the narration player to an artifact: rebuilds steps when
 * blocks change (stopping playback), highlights + scrolls the current
 * block via its `artifact-block-<id>` DOM id, and stops on unmount.
 */

export interface NarrationBinding {
  readonly voice: VoiceSettingsBinding;
  readonly state: NarrationPlayerState;
  readonly currentBlockId: string | null;
  play(): void;
  pause(): void;
  resume(): void;
  next(): void;
  previous(): void;
  stop(): void;
}

export function useNarration(artifact: Artifact): NarrationBinding {
  const voice = useVoiceSettings();
  const [state, setState] = useState<NarrationPlayerState>({ phase: "idle" });
  const settingsRef = useRef(voice.settings);
  useEffect(() => {
    settingsRef.current = voice.settings;
  }, [voice.settings]);
  const steps = useMemo(() => narrationSteps(artifact), [artifact]);
  const playerRef = useRef<NarrationPlayer | null>(null);

  useEffect(() => {
    const player = createNarrationPlayer({
      tts: voice.tts,
      steps,
      settings: () => settingsRef.current,
      onState: setState,
    });
    playerRef.current = player;
    return () => {
      player.stop();
      playerRef.current = null;
    };
  }, [steps, voice.tts]);

  const currentBlockId =
    state.phase === "playing" || state.phase === "paused" || state.phase === "error"
      ? (steps[state.index]?.blockId ?? null)
      : null;

  useEffect(() => {
    if (currentBlockId === null) return;
    const element = document.getElementById(`artifact-block-${currentBlockId}`);
    if (element === null) return;
    element.setAttribute("data-narration-current", "true");
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    return () => element.removeAttribute("data-narration-current");
  }, [currentBlockId]);

  const player = (): NarrationPlayer | null => playerRef.current;
  return {
    voice,
    state,
    currentBlockId,
    play: () => player()?.play(state.phase === "error" ? state.index : 0),
    pause: () => player()?.pause(),
    resume: () => player()?.resume(),
    next: () => player()?.next(),
    previous: () => player()?.previous(),
    stop: () => player()?.stop(),
  };
}
