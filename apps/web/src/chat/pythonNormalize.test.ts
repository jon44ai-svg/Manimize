import { describe, expect, it } from "vitest";
import { parseStoredMessage } from "../storage/fieldsMessage";
import { normalizeEvent, normalizeOutcome } from "./normalize";
import { normalizeProject } from "./normalizeStorage";
import { starterScene } from "./starterScene";

/** Python turn facts survive outcome/event/storage normalization. */

const PYTHON = {
  code: "class Bars(Scene):\n    def construct(self):\n        self.wait(1)",
  status: "ok",
  message: null,
  durationMs: 42,
};

describe("python normalization", () => {
  it("outcome carries kind python and the run view", () => {
    const outcome = normalizeOutcome({ kind: "python", scene: starterScene(), python: PYTHON });
    expect(outcome.kind).toBe("python");
    expect(outcome.python).toEqual(PYTHON);
  });

  it("malformed python degrades to null, not a crash", () => {
    expect(normalizeOutcome({ kind: "python", python: { code: 3 } }).python).toBeNull();
    expect(normalizeOutcome({ kind: "scene" }).python).toBeNull();
  });

  it("python events map to status views", () => {
    expect(normalizeEvent({ type: "python", status: "running", message: null })).toEqual({
      type: "python",
      status: "running",
      message: null,
    });
    expect(normalizeEvent({ type: "python", status: "error", message: "boom" })).toEqual({
      type: "python",
      status: "error",
      message: "boom",
    });
  });

  it("stored messages round-trip python and python turn outcome", () => {
    const stored = parseStoredMessage({
      id: "m1",
      role: "assistant",
      content: "Built from Python",
      at: "2026-12-19T09:00:00.000Z",
      python: PYTHON,
      turn: {
        outcome: "python",
        attempts: 1,
        elapsedMs: 100,
        providerLabel: "Fake · model",
        detail: [],
      },
    });
    expect(stored?.python).toEqual(PYTHON);
    expect(stored?.turn?.outcome).toBe("python");

    const project = normalizeProject({
      exportedAt: "2026-12-19T09:00:00.000Z",
      messages: [
        {
          id: "m1",
          role: "assistant",
          text: "Built from Python",
          at: "2026-12-19T09:00:00.000Z",
          python: PYTHON,
        },
      ],
      scene: starterScene(),
      decisionLog: [],
    });
    expect(project?.messages[0]?.python).toEqual(PYTHON);
  });
});
