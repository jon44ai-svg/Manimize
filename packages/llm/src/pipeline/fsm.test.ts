import { describe, expect, it } from "vitest";
import { GenerationFsm, isTerminalState, transition, type GenerationState } from "./fsm.js";

describe("generation FSM", () => {
  it("walks the happy path idle -> done", () => {
    const fsm = new GenerationFsm();
    expect(fsm.state).toBe("idle");
    fsm.send("start");
    fsm.send("guard-passed");
    fsm.send("routed");
    fsm.send("output-received");
    fsm.send("valid");
    expect(fsm.send("quality-passed")).toBe("done");
    expect(isTerminalState(fsm.state)).toBe(true);
  });

  it("loops repairing -> generating and quality -> repairing", () => {
    expect(transition("validating", "invalid")).toBe("repairing");
    expect(transition("repairing", "repair")).toBe("generating");
    expect(transition("quality", "quality-repair")).toBe("repairing");
    expect(transition("repairing", "give-up")).toBe("failed");
    expect(transition("guarding", "guard-denied")).toBe("failed");
  });

  it("cancels and fails from every live state", () => {
    const live: readonly GenerationState[] = [
      "guarding",
      "routing",
      "generating",
      "validating",
      "repairing",
      "quality",
    ];
    for (const state of live) {
      expect(transition(state, "cancel")).toBe("cancelled");
      expect(transition(state, "fail")).toBe("failed");
    }
    expect(transition("idle", "cancel")).toBe("cancelled");
  });

  it("rejects illegal transitions and terminal exits", () => {
    expect(transition("idle", "valid")).toBeNull();
    expect(transition("generating", "quality-passed")).toBeNull();
    expect(transition("done", "start")).toBeNull();
    expect(transition("failed", "cancel")).toBeNull();
    expect(() => new GenerationFsm().send("routed")).toThrow(/illegal generation transition/);
  });
});
