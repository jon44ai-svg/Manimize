import { REAL_NARRATION_TIMERS } from "./narrationSteps";
import type { NarrationPlayer, NarrationPlayerDeps, NarrationPlayerState } from "./narrationSteps";

/**
 * Narration play-through: speaks text, dwells on diagrams, reports
 * the current block. Android TTS cannot pause: pause stops, resume
 * restarts the block (`supportsPause` from engine status decides).
 */

export function createNarrationPlayer(deps: NarrationPlayerDeps): NarrationPlayer {
  const timers = deps.timers ?? REAL_NARRATION_TIMERS;
  let state: NarrationPlayerState = { phase: "idle" };
  let generation = 0;
  let supportsPause = false;
  let cancelDwell: (() => void) | null = null;
  let dwellEndsAt = 0;
  let dwellRemainingMs = 0;

  const emit = (next: NarrationPlayerState): void => {
    state = next;
    deps.onState(next);
  };

  const clearDwell = (): void => {
    cancelDwell?.();
    cancelDwell = null;
  };

  const runStep = async (index: number, mine: number): Promise<void> => {
    const step = deps.steps[index];
    if (step === undefined) {
      emit({ phase: "finished" });
      return;
    }
    emit({ phase: "playing", index });
    if (step.kind === "diagram" || step.text.length === 0) {
      const dwellMs = step.kind === "diagram" ? deps.settings().diagramDwellSeconds * 1000 : 0;
      dwellRemainingMs = dwellMs;
      await new Promise<void>((resolve) => {
        dwellEndsAt = timers.now() + dwellMs;
        cancelDwell = timers.schedule(resolve, dwellMs);
      });
      cancelDwell = null;
      if (mine !== generation || state.phase !== "playing") return;
      await runStep(index + 1, mine);
      return;
    }
    const settings = deps.settings();
    const outcome = await deps.tts.speak({
      text: step.text,
      language: settings.language,
      voiceName: settings.voiceName,
      rate: settings.rate,
      pitch: settings.pitch,
    });
    if (mine !== generation || state.phase !== "playing") return;
    if (outcome.kind === "error") {
      emit({ phase: "error", index, message: outcome.message });
      return;
    }
    if (outcome.kind === "finished") await runStep(index + 1, mine);
  };

  const startAt = (index: number): void => {
    generation += 1;
    const mine = generation;
    clearDwell();
    deps.tts.stop();
    // Emit synchronously so rapid skips advance from the target, not
    // from the stale index while the engine probe resolves.
    if (index < deps.steps.length) emit({ phase: "playing", index });
    void (async () => {
      supportsPause = (await deps.tts.status()).supportsPause;
      if (mine === generation) await runStep(index, mine);
    })();
  };

  const currentIndex = (): number =>
    state.phase === "playing" || state.phase === "paused" || state.phase === "error"
      ? state.index
      : 0;

  const skip = (delta: number): void => {
    if (state.phase !== "playing" && state.phase !== "paused") return;
    const target = currentIndex() + delta;
    if (target >= deps.steps.length) {
      generation += 1;
      clearDwell();
      deps.tts.stop();
      emit({ phase: "finished" });
    } else if (state.phase === "playing") {
      startAt(Math.max(0, target));
    } else {
      generation += 1;
      clearDwell();
      deps.tts.stop();
      emit({ phase: "paused", index: Math.max(0, target) });
    }
  };

  return {
    play: (fromIndex = 0) => startAt(Math.max(0, Math.min(fromIndex, deps.steps.length))),
    pause: () => {
      if (state.phase !== "playing") return;
      const index = state.index;
      if (cancelDwell !== null) {
        dwellRemainingMs = Math.max(0, dwellEndsAt - timers.now());
        clearDwell();
        generation += 1;
      } else if (supportsPause) {
        deps.tts.pause();
      } else {
        generation += 1;
        deps.tts.stop();
      }
      emit({ phase: "paused", index });
    },
    resume: () => {
      if (state.phase !== "paused") return;
      const index = state.index;
      const step = deps.steps[index];
      if (step?.kind === "text" && step.text.length > 0 && supportsPause) {
        emit({ phase: "playing", index });
        deps.tts.resume();
        return;
      }
      if (step?.kind === "diagram" && dwellRemainingMs > 0) {
        generation += 1;
        const mine = generation;
        emit({ phase: "playing", index });
        dwellEndsAt = timers.now() + dwellRemainingMs;
        cancelDwell = timers.schedule(() => {
          cancelDwell = null;
          if (mine === generation && state.phase === "playing") void runStep(index + 1, mine);
        }, dwellRemainingMs);
        return;
      }
      startAt(index);
    },
    next: () => skip(1),
    previous: () => skip(-1),
    stop: () => {
      generation += 1;
      clearDwell();
      deps.tts.stop();
      emit({ phase: "idle" });
    },
    state: () => state,
  };
}
