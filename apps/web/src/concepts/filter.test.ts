import { describe, expect, it } from "vitest";
import type { Template } from "@manimize/templates";
import { conceptIdFromHash, filterConcepts, hashForConcept, paperOptions } from "./filter";
import { conceptRegistry, type ConceptViz } from "./registry";

const stubTemplate: Template = {
  id: "stub",
  title: "Stub",
  description: "stub",
  params: [],
  duration: 1,
  loop: true,
  texLabels: () => [],
  createScene: () => {
    throw new Error("not rendered in filter tests");
  },
};

function entry(overrides: Partial<ConceptViz>): ConceptViz {
  return {
    id: "x",
    paperId: "paper-x",
    paperTitle: "Paper X",
    arxiv: "0000.00000",
    title: "concept x scene",
    concept: "concept x",
    explanation: "explains x",
    citation: "Doe (2026). Paper X.",
    template: stubTemplate,
    ...overrides,
  };
}

const catalog: readonly ConceptViz[] = [
  entry({ id: "a1", paperId: "attention", concept: "scaled dot-product attention" }),
  entry({ id: "a2", paperId: "attention", concept: "multi-head attention" }),
  entry({
    id: "d1",
    paperId: "diffusion",
    arxiv: "2006.11239",
    paperTitle: "Denoising Diffusion Probabilistic Models",
    concept: "forward noising process",
  }),
];

describe("filterConcepts", () => {
  it("matches every query token across fields, case-insensitively", () => {
    expect(filterConcepts(catalog, "ATTENTION scaled", null).map((e) => e.id)).toEqual(["a1"]);
    expect(filterConcepts(catalog, "2006.11239", null).map((e) => e.id)).toEqual(["d1"]);
    expect(filterConcepts(catalog, "", null)).toHaveLength(3);
    expect(filterConcepts(catalog, "nope", null)).toEqual([]);
  });

  it("filters by paper and combines with search", () => {
    expect(filterConcepts(catalog, "", "attention").map((e) => e.id)).toEqual(["a1", "a2"]);
    expect(filterConcepts(catalog, "multi", "diffusion")).toEqual([]);
  });
});

describe("paperOptions", () => {
  it("counts concepts per paper in registry order", () => {
    expect(paperOptions(catalog).map((p) => [p.paperId, p.count])).toEqual([
      ["attention", 2],
      ["diffusion", 1],
    ]);
  });
});

describe("concept deep links", () => {
  it("round-trips #/c/<id> and rejects share/other hashes", () => {
    expect(conceptIdFromHash(hashForConcept("paper-attention--q-k-v"))).toBe(
      "paper-attention--q-k-v",
    );
    expect(conceptIdFromHash("#/s/v1abc")).toBeNull();
    expect(conceptIdFromHash("#/c/")).toBeNull();
    expect(conceptIdFromHash("")).toBeNull();
  });
});

describe("concept registry", () => {
  it("holds the real 100-concept catalog: 10 papers × 10 concepts", () => {
    expect(conceptRegistry).toHaveLength(100);
    expect(paperOptions(conceptRegistry).map((p) => p.count)).toEqual(
      Array.from({ length: 10 }, () => 10),
    );
  });

  it("has unique ids and complete fields for every entry", () => {
    expect(new Set(conceptRegistry.map((e) => e.id)).size).toBe(conceptRegistry.length);
    for (const concept of conceptRegistry) {
      expect(concept.paperTitle).not.toBe("");
      expect(concept.arxiv).not.toBe("");
      expect(concept.explanation).not.toBe("");
      expect(concept.citation).not.toBe("");
    }
  });
});
