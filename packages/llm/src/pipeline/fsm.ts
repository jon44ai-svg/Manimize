/**
 * Generation lifecycle FSM. generate.ts drives it; illegal transitions
 * return null so orchestration bugs surface in tests, not as stuck UI.
 *
 * idle -> guarding -> routing -> generating -> validating
 * validating -> quality -> done | repairing -> generating (repair loop)
 * validating -> repairing; any live state -> failed | cancelled
 */

export type GenerationState =
  | "idle"
  | "guarding"
  | "routing"
  | "generating"
  | "validating"
  | "repairing"
  | "quality"
  | "done"
  | "failed"
  | "cancelled";

export type GenerationFsmEvent =
  | "start"
  | "guard-passed"
  | "guard-denied"
  | "routed"
  | "output-received"
  | "valid"
  | "invalid"
  | "repair"
  | "give-up"
  | "quality-passed"
  | "quality-repair"
  | "fail"
  | "cancel";

const TABLE: Readonly<
  Record<GenerationState, Readonly<Partial<Record<GenerationFsmEvent, GenerationState>>>>
> = {
  idle: { start: "guarding", cancel: "cancelled" },
  guarding: {
    "guard-passed": "routing",
    "guard-denied": "failed",
    fail: "failed",
    cancel: "cancelled",
  },
  routing: { routed: "generating", fail: "failed", cancel: "cancelled" },
  generating: { "output-received": "validating", fail: "failed", cancel: "cancelled" },
  validating: { valid: "quality", invalid: "repairing", fail: "failed", cancel: "cancelled" },
  repairing: { repair: "generating", "give-up": "failed", fail: "failed", cancel: "cancelled" },
  quality: {
    "quality-passed": "done",
    "quality-repair": "repairing",
    fail: "failed",
    cancel: "cancelled",
  },
  done: {},
  failed: {},
  cancelled: {},
};

export function isTerminalState(state: GenerationState): boolean {
  return state === "done" || state === "failed" || state === "cancelled";
}

/** Next state, or null when the event is illegal in the current state. */
export function transition(
  state: GenerationState,
  event: GenerationFsmEvent,
): GenerationState | null {
  const next = TABLE[state][event];
  return next === undefined ? null : next;
}

/** Stateful driver used by the orchestrator; throws on illegal transitions. */
export class GenerationFsm {
  private currentState: GenerationState = "idle";

  get state(): GenerationState {
    return this.currentState;
  }

  send(event: GenerationFsmEvent): GenerationState {
    const next = transition(this.currentState, event);
    if (next === null) {
      throw new Error(`illegal generation transition: ${this.currentState} + ${event}`);
    }
    this.currentState = next;
    return next;
  }
}
