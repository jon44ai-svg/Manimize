import { spokenTextForBlock } from "../platform/speechText";
import type { TextToSpeechPort, VoiceSettings } from "../platform/speechTypes";
import type { NarrationArtifactInput } from "./narrationScript";

/** Narration steps + player state/timer types (see narrationPlayer.ts). */

export type NarrationStep =
  | { readonly kind: "text"; readonly blockId: string; readonly text: string }
  | { readonly kind: "diagram"; readonly blockId: string; readonly title: string };

export function narrationSteps(artifact: NarrationArtifactInput): readonly NarrationStep[] {
  return artifact.blocks.map((block) =>
    block.kind === "diagram"
      ? { kind: "diagram" as const, blockId: block.id, title: block.title ?? "" }
      : { kind: "text" as const, blockId: block.id, text: spokenTextForBlock(block) },
  );
}

export type NarrationPlayerState =
  | { readonly phase: "idle" }
  | { readonly phase: "playing"; readonly index: number }
  | { readonly phase: "paused"; readonly index: number }
  | { readonly phase: "finished" }
  | { readonly phase: "error"; readonly index: number; readonly message: string };

/** schedule returns a cancel function (no timer-handle casts). */
export interface NarrationTimers {
  schedule(callback: () => void, ms: number): () => void;
  now(): number;
}

export const REAL_NARRATION_TIMERS: NarrationTimers = {
  schedule: (callback, ms) => {
    const handle = setTimeout(callback, ms);
    return () => clearTimeout(handle);
  },
  now: () => Date.now(),
};

export interface NarrationPlayerDeps {
  readonly tts: TextToSpeechPort;
  readonly steps: readonly NarrationStep[];
  /** Read per step so voice/rate changes apply from the next block. */
  settings(): VoiceSettings;
  onState(state: NarrationPlayerState): void;
  readonly timers?: NarrationTimers;
}

export interface NarrationPlayer {
  play(fromIndex?: number): void;
  pause(): void;
  resume(): void;
  next(): void;
  previous(): void;
  stop(): void;
  state(): NarrationPlayerState;
}
