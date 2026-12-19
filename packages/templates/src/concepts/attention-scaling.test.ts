import { describe, expect, it } from "vitest";
import { isFrameScene, parseFrameScene } from "@manimize/ir/frame";
import { defaultParams, resolveParams } from "../types.js";
import { attentionConcepts } from "./attention.js";
import { scalingConcepts } from "./scaling.js";
import type { ConceptViz } from "./index.js";

const ALL: readonly ConceptViz[] = [...attentionConcepts, ...scalingConcepts];

describe("concept catalogs", () => {
  it("has 10 distinct concepts per paper with unique ids", () => {
    expect(attentionConcepts).toHaveLength(10);
    expect(scalingConcepts).toHaveLength(10);
    expect(new Set(ALL.map((c) => c.id)).size).toBe(20);
    expect(new Set(ALL.map((c) => c.concept)).size).toBe(20);
    for (const c of attentionConcepts) {
      expect(c.id).toMatch(/^concept-attention-[a-z0-9-]+$/);
      expect(c.arxiv).toBe("1706.03762");
      expect(c.paperId).toBe("attention");
    }
    for (const c of scalingConcepts) {
      expect(c.id).toMatch(/^concept-scaling-[a-z0-9-]+$/);
      expect(c.arxiv).toBe("2001.08361");
      expect(c.paperId).toBe("scaling-laws");
    }
  });

  it("every entry carries explanation, citation and a matching template", () => {
    for (const c of ALL) {
      expect(c.explanation.length).toBeGreaterThan(30);
      expect(c.citation).toMatch(/§|Table|Fig|Eq/);
      expect(c.citation).toMatch(/p\.|pp\./);
      expect(c.title).toBe(c.concept);
      expect(c.template.id).toBe(c.id);
      expect(c.template.title).toBe(c.concept);
      expect(c.template.description).toBe(c.explanation);
      expect(c.template.duration).toBeGreaterThan(0);
      expect(c.template.loop).toBe(true);
    }
  });
});

describe.each(ALL.map((c) => [c.id, c] as const))("concept %s", (_id, concept) => {
  const tpl = concept.template;

  it("has at least one meaningful, well-formed slider", () => {
    expect(tpl.params.length).toBeGreaterThanOrEqual(1);
    for (const p of tpl.params) {
      expect(p.max).toBeGreaterThan(p.min);
      expect(p.step).toBeGreaterThan(0);
      expect(p.default).toBeGreaterThanOrEqual(p.min);
      expect(p.default).toBeLessThanOrEqual(p.max);
      expect(p.label.length).toBeGreaterThan(0);
    }
    // Slider actually changes the scene (not a decorative control).
    const param = tpl.params[0];
    if (!param) throw new Error("missing slider");
    const low = tpl.createScene({ [param.key]: param.min }, tpl.duration / 2);
    const high = tpl.createScene({ [param.key]: param.max }, tpl.duration / 2);
    expect(high).not.toEqual(low);
  });

  it("params resolve: defaults filled, extremes clamped, junk ignored", () => {
    expect(resolveParams(tpl.params, {})).toEqual(defaultParams(tpl.params));
    for (const p of tpl.params) {
      expect(resolveParams(tpl.params, { [p.key]: 1e9 })[p.key]).toBe(p.max);
      expect(resolveParams(tpl.params, { [p.key]: -1e9 })[p.key]).toBe(p.min);
      expect(resolveParams(tpl.params, { [p.key]: NaN })[p.key]).toBe(p.default);
    }
  });

  it("produces valid, deterministic IR at t=0, mid, end", () => {
    for (const t of [0, tpl.duration / 2, tpl.duration]) {
      const a = tpl.createScene({}, t);
      const b = tpl.createScene({}, t);
      expect(isFrameScene(a)).toBe(true);
      expect(parseFrameScene(JSON.parse(JSON.stringify(a)))).toEqual(a);
      expect(b).toEqual(a);
      expect(a.id).toBe(concept.id);
      expect(a.nodes.length).toBeGreaterThan(5);
      expect(a.timeline.duration).toBe(tpl.duration);
      expect(a.params).toEqual(tpl.params);
      expect(new Set(a.nodes.map((n) => n.id)).size).toBe(a.nodes.length);
    }
  });

  it("animates over time and survives extreme params / t", () => {
    expect(tpl.createScene({}, 0)).not.toEqual(tpl.createScene({}, tpl.duration));
    const junk: Record<string, number> = {};
    for (const p of tpl.params) junk[p.key] = 1e9;
    expect(isFrameScene(tpl.createScene(junk, -5))).toBe(true);
    for (const p of tpl.params) junk[p.key] = -1e9;
    expect(isFrameScene(tpl.createScene(junk, 1e9))).toBe(true);
    expect(isFrameScene(tpl.createScene({ bogus: NaN }, NaN))).toBe(true);
  });
});

describe.each(ALL.map((c) => [c.id, c] as const))("concept %s labels", (_id, concept) => {
  const tpl = concept.template;
  it("has KaTeX labels that track the slider", () => {
    const param = tpl.params[0];
    if (!param) throw new Error("missing slider");
    const labels = tpl.texLabels({});
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(label.length).toBeGreaterThan(0);
    expect(tpl.texLabels({ [param.key]: param.min })).not.toEqual(
      tpl.texLabels({ [param.key]: param.max }),
    );
    const scene = tpl.createScene({}, tpl.duration / 2);
    expect(scene.nodes.some((n) => n.kind === "tex")).toBe(true);
  });
});
