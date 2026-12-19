import { describe, expect, it } from "vitest";
import { isFrameScene, parseFrameScene } from "@manimize/ir/frame";
import docsJson from "../../../../docs/concepts/deepseek-wan.json";
import { deepseekConcepts } from "./deepseek.js";
import { wanConcepts } from "./wan.js";
import type { ConceptViz } from "./index.js";

const ALL: readonly ConceptViz[] = [...deepseekConcepts, ...wanConcepts];

describe("concept streams D (DeepSeek-R1 + Wan-Animate-2)", () => {
  it("has 10 distinct concepts per paper with prefixed unique ids", () => {
    expect(deepseekConcepts).toHaveLength(10);
    expect(wanConcepts).toHaveLength(10);
    expect(new Set(ALL.map((c) => c.id)).size).toBe(20);
    expect(new Set(ALL.map((c) => c.concept)).size).toBe(20);
    for (const c of deepseekConcepts) {
      expect(c.id.startsWith("concept-deepseek-")).toBe(true);
      expect(c.paperId).toBe("deepseek-r1");
      expect(c.arxiv).toBe("2501.12948");
    }
    for (const c of wanConcepts) {
      expect(c.id.startsWith("concept-wan-")).toBe(true);
      expect(c.paperId).toBe("wan-animate-2");
      expect(c.arxiv).toBe("2608.06009");
    }
  });

  it("every concept cites a section and page and explains itself in one line", () => {
    for (const c of ALL) {
      expect(c.citation).toMatch(/§.+p\. \d+/);
      expect(c.explanation.length).toBeGreaterThan(40);
      expect(c.explanation).not.toContain("\n");
      expect(c.title).toContain(c.concept);
      expect(c.template.id).toBe(c.id);
      expect(c.template.title).toBe(c.title);
      expect(c.template.description).toContain(c.arxiv);
    }
  });

  it("docs JSON mirror covers exactly these 20 concepts, field for field", () => {
    expect(docsJson.concepts.map((c) => c.id).sort()).toEqual(ALL.map((c) => c.id).sort());
    for (const c of ALL) {
      const entry = docsJson.concepts.find((e) => e.id === c.id);
      expect(entry?.paperId).toBe(c.paperId);
      expect(entry?.arxiv).toBe(c.arxiv);
      expect(entry?.title).toBe(c.title);
      expect(entry?.concept).toBe(c.concept);
      expect(entry?.explanation).toBe(c.explanation);
      expect(entry?.citation).toBe(c.citation);
      expect(entry?.vizDesign.length).toBeGreaterThan(40);
      expect(entry?.sliders).toHaveLength(c.template.params.length);
    }
  });
});

describe.each(ALL.map((c) => [c.id, c] as const))("concept %s", (_id, concept) => {
  const tpl = concept.template;

  it("has at least one well-formed slider", () => {
    expect(tpl.params.length).toBeGreaterThanOrEqual(1);
    const keys = new Set<string>();
    for (const p of tpl.params) {
      expect(p.max).toBeGreaterThan(p.min);
      expect(p.default).toBeGreaterThanOrEqual(p.min);
      expect(p.default).toBeLessThanOrEqual(p.max);
      expect(keys.has(p.key)).toBe(false);
      keys.add(p.key);
    }
  });

  it("produces valid, deterministic IR at t=0, mid, end", () => {
    for (const t of [0, tpl.duration / 2, tpl.duration]) {
      const a = tpl.createScene({}, t);
      expect(tpl.createScene({}, t)).toEqual(a);
      expect(isFrameScene(a)).toBe(true);
      expect(parseFrameScene(JSON.parse(JSON.stringify(a)))).toEqual(a);
      expect(a.id).toBe(concept.id);
      expect(a.nodes.length).toBeGreaterThan(5);
      expect(a.nodes.some((n) => n.kind === "tex")).toBe(true);
      expect(new Set(a.nodes.map((n) => n.id)).size).toBe(a.nodes.length);
    }
  });

  it("scene actually changes over time and with its slider", () => {
    const start = JSON.stringify(tpl.createScene({}, 0).nodes);
    const end = JSON.stringify(tpl.createScene({}, tpl.duration).nodes);
    expect(end).not.toBe(start);
    const first = tpl.params[0];
    if (first) {
      const lo = JSON.stringify(tpl.createScene({ [first.key]: first.min }, 5).nodes);
      const hi = JSON.stringify(tpl.createScene({ [first.key]: first.max }, 5).nodes);
      expect(hi).not.toBe(lo);
    }
  });

  it("survives extreme/junk params and has KaTeX labels", () => {
    const junk: Record<string, number> = {};
    for (const p of tpl.params) junk[p.key] = 1e9;
    expect(isFrameScene(tpl.createScene(junk, -5))).toBe(true);
    for (const p of tpl.params) junk[p.key] = -1e9;
    expect(isFrameScene(tpl.createScene(junk, 1e9))).toBe(true);
    expect(isFrameScene(tpl.createScene({ bogus: NaN }, NaN))).toBe(true);
    const labels = tpl.texLabels({});
    expect(labels.length).toBeGreaterThanOrEqual(1);
    for (const l of labels) expect(l.length).toBeGreaterThan(0);
  });
});
