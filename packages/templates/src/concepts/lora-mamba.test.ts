import { describe, expect, it } from "vitest";
import { isFrameScene, parseFrameScene } from "@manimize/ir/frame";
import { loraConcepts } from "./lora.js";
import { mambaConcepts } from "./mamba.js";
import type { ConceptViz } from "./index.js";

const groups: readonly (readonly [string, string, readonly ConceptViz[]])[] = [
  ["lora", "2106.09685", loraConcepts],
  ["mamba", "2312.00752", mambaConcepts],
];
const all = [...loraConcepts, ...mambaConcepts];

describe("concept catalogs", () => {
  it("has exactly 10 distinct concepts per paper", () => {
    for (const [paperId, arxiv, concepts] of groups) {
      expect(concepts).toHaveLength(10);
      for (const c of concepts) {
        expect(c.paperId).toBe(paperId);
        expect(c.arxiv).toBe(arxiv);
        expect(c.id.startsWith(`concept-${paperId}-`)).toBe(true);
        expect(c.template.id).toBe(c.id);
        expect(c.title.length).toBeGreaterThan(3);
        expect(c.concept.length).toBeGreaterThan(3);
        expect(c.explanation.length).toBeGreaterThan(30);
        expect(c.citation).toMatch(/§.+p\. \d+/);
      }
    }
    expect(new Set(all.map((c) => c.id)).size).toBe(20);
    expect(new Set(all.map((c) => c.concept)).size).toBe(20);
  });
});

describe.each(all.map((c) => [c.id, c] as const))("concept %s", (_id, c) => {
  it("has at least one well-formed slider and TeX labels", () => {
    expect(c.template.params.length).toBeGreaterThanOrEqual(1);
    for (const p of c.template.params) {
      expect(p.max).toBeGreaterThan(p.min);
      expect(p.default).toBeGreaterThanOrEqual(p.min);
      expect(p.default).toBeLessThanOrEqual(p.max);
      expect(p.step).toBeGreaterThan(0);
    }
    const labels = c.template.texLabels({});
    expect(labels.length).toBeGreaterThanOrEqual(2);
    for (const label of labels) expect(label.length).toBeGreaterThan(0);
  });

  it("produces valid deterministic IR across time and slider extremes", () => {
    const [param] = c.template.params;
    if (!param) throw new Error("missing slider");
    for (const t of [0, c.template.duration / 2, c.template.duration]) {
      const scene = c.template.createScene({}, t);
      expect(isFrameScene(scene)).toBe(true);
      expect(parseFrameScene(JSON.parse(JSON.stringify(scene)))).toEqual(scene);
      expect(c.template.createScene({}, t)).toEqual(scene);
      expect(scene.nodes.length).toBeGreaterThan(5);
      expect(scene.nodes.some((n) => n.kind === "tex")).toBe(true);
      const ids = scene.nodes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const low = c.template.createScene({ [param.key]: param.min }, 4);
    const high = c.template.createScene({ [param.key]: param.max }, 4);
    expect(isFrameScene(low)).toBe(true);
    expect(isFrameScene(high)).toBe(true);
    expect(high).not.toEqual(low);
    expect(c.template.createScene({}, 0)).not.toEqual(
      c.template.createScene({}, c.template.duration),
    );
    expect(c.template.texLabels({ [param.key]: param.min })).not.toEqual(
      c.template.texLabels({ [param.key]: param.max }),
    );
  });

  it("survives junk params and out-of-range t", () => {
    expect(isFrameScene(c.template.createScene({ bogus: Number.NaN }, Number.NaN))).toBe(true);
    expect(isFrameScene(c.template.createScene({}, -5))).toBe(true);
    expect(isFrameScene(c.template.createScene({}, 1e9))).toBe(true);
  });
});
