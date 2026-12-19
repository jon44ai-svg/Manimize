import { describe, expect, it } from "vitest";
import { allConcepts } from "./index.js";

const EXPECTED_PAPERS: readonly (readonly [string, string])[] = [
  ["attention", "1706.03762"],
  ["scaling-laws", "2001.08361"],
  ["diffusion", "2006.11239"],
  ["flash-attention", "2205.14135"],
  ["lora", "2106.09685"],
  ["mamba", "2312.00752"],
  ["deepseek-r1", "2501.12948"],
  ["wan-animate-2", "2608.06009"],
  ["riemann-grh", "2611.38136"],
  ["qwen4-35b-a3b", "2612.17856"],
];

describe("allConcepts catalog", () => {
  it("holds exactly 100 concepts, 10 per paper, in catalog order", () => {
    expect(allConcepts).toHaveLength(100);
    for (const [index, [paperId, arxiv]] of EXPECTED_PAPERS.entries()) {
      const group = allConcepts.slice(index * 10, index * 10 + 10);
      expect(group).toHaveLength(10);
      for (const concept of group) {
        expect(concept.paperId).toBe(paperId);
        expect(concept.arxiv).toBe(arxiv);
      }
    }
  });

  it("has unique ids and complete fields for every concept", () => {
    expect(new Set(allConcepts.map((c) => c.id)).size).toBe(100);
    expect(new Set(allConcepts.map((c) => c.template.id)).size).toBe(100);
    for (const concept of allConcepts) {
      expect(concept.paperTitle).not.toBe("");
      expect(concept.title).not.toBe("");
      expect(concept.concept).not.toBe("");
      expect(concept.explanation).not.toBe("");
      expect(concept.citation).not.toBe("");
      expect(concept.template.params.length).toBeGreaterThan(0);
    }
  });

  it("keeps one paperTitle per paperId", () => {
    const titles = new Map<string, string>();
    for (const concept of allConcepts) {
      const seen = titles.get(concept.paperId);
      if (seen === undefined) titles.set(concept.paperId, concept.paperTitle);
      else expect(concept.paperTitle).toBe(seen);
    }
    expect(titles.size).toBe(10);
  });
});
