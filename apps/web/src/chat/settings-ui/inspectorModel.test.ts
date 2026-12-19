import { describe, expect, it } from "vitest";
import type { DecisionLogEntry, DecisionPoint } from "@manimize/llm";
import {
  decisionModeFromLog,
  decisionPointLabel,
  groupDecisionLog,
  sortedDistribution,
  topChoice,
} from "./inspectorModel";

let counter = 0;
function entry(
  point: DecisionPoint,
  atSeconds: number,
  source: DecisionLogEntry["source"] = "fallback",
  probabilities: Readonly<Record<string, number>> = {},
): DecisionLogEntry {
  counter += 1;
  return {
    id: `entry-${counter}`,
    at: new Date(Date.UTC(2026, 11, 19, 0, 0, atSeconds)).toISOString(),
    point,
    source,
    summary: `${point} summary`,
    probabilities,
    latencyMs: 1,
    usage: null,
  };
}

describe("groupDecisionLog", () => {
  it("groups one turn's consecutive entries together, newest turn first", () => {
    const groups = groupDecisionLog([
      entry("injection-guard", 0),
      entry("intent-routing", 1),
      entry("quality-gate", 5),
      entry("injection-guard", 120),
      entry("intent-routing", 121),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.entries.map((e) => e.point)).toEqual(["injection-guard", "intent-routing"]);
    expect(groups[1]?.entries).toHaveLength(3);
  });

  it("splits fast back-to-back turns on a repeated turn-opening point", () => {
    const groups = groupDecisionLog([
      entry("intent-routing", 0),
      entry("quality-gate", 2),
      entry("intent-routing", 4),
      entry("quality-gate", 6),
    ]);
    expect(groups).toHaveLength(2);
  });

  it("counts model vs heuristic entries per group", () => {
    const groups = groupDecisionLog([
      entry("intent-routing", 0, "jev"),
      entry("quality-gate", 1, "fallback"),
    ]);
    expect(groups[0]).toMatchObject({ modelCount: 1, heuristicCount: 1 });
  });

  it("returns no groups for an empty log", () => {
    expect(groupDecisionLog([])).toEqual([]);
  });
});

describe("topChoice / sortedDistribution", () => {
  it("picks the highest-probability label", () => {
    expect(topChoice({ scene: 0.2, clarify: 0.8 })).toEqual({ label: "clarify", probability: 0.8 });
    expect(sortedDistribution({ scene: 0.2, clarify: 0.8, explain: 0 })).toEqual([
      { label: "clarify", probability: 0.8 },
      { label: "scene", probability: 0.2 },
    ]);
  });

  it("returns null for empty or all-zero distributions (no 0% bars)", () => {
    expect(topChoice({})).toBeNull();
    expect(topChoice({ scene: 0, clarify: 0 })).toBeNull();
  });
});

describe("labels", () => {
  it("humanizes point ids and derives the mode from the log", () => {
    expect(decisionPointLabel("template-ranking")).toBe("Template ranking");
    expect(decisionModeFromLog([])).toBe("No decisions yet");
    expect(decisionModeFromLog([entry("intent-routing", 0)])).toContain("Heuristic fallback");
    expect(decisionModeFromLog([entry("intent-routing", 0, "jev")])).toContain("Decision model");
  });
});
