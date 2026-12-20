import { describe, expect, it } from "vitest";
import { tokenUsage } from "../providers/usage.js";
import { issue } from "./envelope.js";
import { TurnBudget, issueSignature } from "./turn-budget.js";

/** Whole-turn budget caps + non-convergence detection. */

const caps = { maxWallMs: 10_000, maxTotalTokens: 1_000, maxCostUsd: 0.1 };

describe("TurnBudget", () => {
  it("stops on wall time, tokens and cost with suggested actions", () => {
    let now = 0;
    const budget = new TurnBudget(caps, () => now);
    expect(budget.checkBeforeRepair(tokenUsage(10, 10, 0.01, null))).toBeNull();
    expect(budget.checkBeforeRepair(tokenUsage(900, 200, null, null))?.reason).toBe("tokens");
    expect(budget.checkBeforeRepair(tokenUsage(1, 1, 0.2, null))?.reason).toBe("cost");
    now = 10_001;
    const stop = budget.checkBeforeRepair(tokenUsage(1, 1, null, null));
    expect(stop?.reason).toBe("wall-time");
    expect(stop?.suggestedActions.join(" ")).toMatch(/stronger model|Simplify/);
    expect(budget.remainingMs()).toBe(0);
  });

  it("unreported usage never trips token/cost caps", () => {
    const budget = new TurnBudget(caps, () => 0);
    expect(budget.checkBeforeRepair(tokenUsage(null, null, null, null))).toBeNull();
  });

  it("same error class twice consecutively is non-converging", () => {
    const budget = new TurnBudget(caps, () => 0);
    const first = [issue("scene", "scene.timeline.tracks[1].targetId", "unknown node")];
    const sameClass = [issue("scene", "scene.timeline.tracks[4].targetId", "unknown node")];
    const different = [issue("invalid_json", "$", "not json")];
    expect(budget.recordInvalidAttempt(first, tokenUsage(1, 1, null, null))).toBeNull();
    expect(budget.recordInvalidAttempt(different, tokenUsage(1, 1, null, null))).toBeNull();
    expect(budget.recordInvalidAttempt(first, tokenUsage(1, 1, null, null))).toBeNull();
    const stop = budget.recordInvalidAttempt(sameClass, tokenUsage(1, 1, null, null));
    expect(stop?.reason).toBe("non-converging");
    budget.recordValidAttempt();
    expect(budget.recordInvalidAttempt(first, tokenUsage(1, 1, null, null))).toBeNull();
  });

  it("issueSignature ignores indices and order", () => {
    const a = issueSignature([
      issue("scene", "scene.nodes[2].id", "x"),
      issue("cap", "scene.nodes", "y"),
    ]);
    const b = issueSignature([
      issue("cap", "scene.nodes", "y"),
      issue("scene", "scene.nodes[9].id", "x"),
    ]);
    expect(a).toBe(b);
  });
});
