import docsJson from "../../../../docs/concepts/diffusion-flash.json";
import { describe, expect, it } from "vitest";
import { isFrameScene, parseFrameScene } from "@manimize/ir/frame";
import { alphaBarAt, diffusionConcepts } from "./diffusion.js";
import { flashConcepts } from "./flashattention.js";
import type { ConceptViz } from "./index.js";

const all: readonly ConceptViz[] = [...diffusionConcepts, ...flashConcepts];

interface DocsConcept {
  readonly id: string;
  readonly paperId: string;
  readonly arxiv: string;
  readonly title: string;
  readonly concept: string;
  readonly explanation: string;
  readonly citation: string;
  readonly vizDesign: string;
}
interface DocsFile {
  readonly concepts: readonly DocsConcept[];
}

describe("concepts stream B registry", () => {
  it("has 10 DDPM + 10 FlashAttention concepts with unique prefixed ids", () => {
    expect(diffusionConcepts).toHaveLength(10);
    expect(flashConcepts).toHaveLength(10);
    expect(new Set(all.map((c) => c.id)).size).toBe(20);
    expect(new Set(all.map((c) => c.concept)).size).toBe(20);
    for (const c of diffusionConcepts) {
      expect(c.id).toMatch(/^concept-diffusion-[a-z0-9-]+$/);
      expect(c.paperId).toBe("diffusion");
      expect(c.arxiv).toBe("2006.11239");
    }
    for (const c of flashConcepts) {
      expect(c.id).toMatch(/^concept-flash-[a-z0-9-]+$/);
      expect(c.paperId).toBe("flash-attention");
      expect(c.arxiv).toBe("2205.14135");
    }
  });

  it("every concept carries citation, explanation and matching template id", () => {
    for (const c of all) {
      expect(c.citation.length).toBeGreaterThan(3);
      expect(c.explanation.length).toBeGreaterThan(20);
      expect(c.template.id).toBe(c.id);
      expect(c.template.title).toBe(c.title);
      expect(c.template.description).toBe(c.explanation);
    }
  });

  it("docs JSON mirrors the code concepts in order", () => {
    const docs: DocsFile = docsJson;
    expect(docs.concepts).toHaveLength(20);
    docs.concepts.forEach((doc, i) => {
      const c = all[i];
      expect(c).toBeDefined();
      expect(doc.id).toBe(c?.id);
      expect(doc.paperId).toBe(c?.paperId);
      expect(doc.arxiv).toBe(c?.arxiv);
      expect(doc.title).toBe(c?.title);
      expect(doc.concept).toBe(c?.concept);
      expect(doc.explanation).toBe(c?.explanation);
      expect(doc.citation).toBe(c?.citation);
      expect(doc.vizDesign.length).toBeGreaterThan(30);
    });
  });
});

describe.each(all.map((c) => [c.id, c] as const))("concept %s", (_id, concept) => {
  const tpl = concept.template;

  it("has at least one well-formed slider and KaTeX labels", () => {
    expect(tpl.params.length).toBeGreaterThanOrEqual(1);
    for (const p of tpl.params) {
      expect(p.max).toBeGreaterThan(p.min);
      expect(p.default).toBeGreaterThanOrEqual(p.min);
      expect(p.default).toBeLessThanOrEqual(p.max);
      expect(p.step).toBeGreaterThan(0);
    }
    const labels = tpl.texLabels({});
    expect(labels.length).toBeGreaterThanOrEqual(2);
    for (const label of labels) expect(label.length).toBeGreaterThan(0);
  });

  it("produces valid deterministic IR at t=0, mid, end", () => {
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
      expect(a.nodes.some((n) => n.kind === "tex")).toBe(true);
    }
  });

  it("slider extremes change the scene and junk params stay valid", () => {
    const param = tpl.params[0];
    expect(param).toBeDefined();
    if (!param) return;
    const low = tpl.createScene({ [param.key]: param.min }, tpl.duration / 2);
    const high = tpl.createScene({ [param.key]: param.max }, tpl.duration / 2);
    expect(isFrameScene(low)).toBe(true);
    expect(isFrameScene(high)).toBe(true);
    expect(high).not.toEqual(low);
    expect(isFrameScene(tpl.createScene({ [param.key]: 1e9 }, -5))).toBe(true);
    expect(isFrameScene(tpl.createScene({ [param.key]: -1e9 }, 1e9))).toBe(true);
    expect(isFrameScene(tpl.createScene({ bogus: NaN }, NaN))).toBe(true);
  });
});

describe("alphaBarAt schedule maths", () => {
  it("starts at 1, decays monotonically, ends near zero for beta_T=0.02", () => {
    expect(alphaBarAt(0.02, 0)).toBe(1);
    let previous = 1;
    for (const t of [100, 250, 500, 750, 1000]) {
      const value = alphaBarAt(0.02, t);
      expect(value).toBeLessThan(previous);
      expect(value).toBeGreaterThan(0);
      previous = value;
    }
    expect(alphaBarAt(0.02, 1000)).toBeLessThan(0.001);
    expect(alphaBarAt(0.08, 500)).toBeLessThan(alphaBarAt(0.02, 500));
  });
});
