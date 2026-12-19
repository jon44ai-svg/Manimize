import doc from "../../../../docs/concepts/riemann-qwen.json";
import { describe, expect, it } from "vitest";
import { isFrameScene, parseFrameScene } from "@manimize/ir/frame";
import { riemannConcepts } from "./riemann.js";
import { qwenConcepts } from "./qwen4.js";
import type { ConceptViz } from "./index.js";

const all: readonly ConceptViz[] = [...riemannConcepts, ...qwenConcepts];

describe("concept streams E (Riemann GRH + Qwen4)", () => {
  it("has 10 distinct concepts per paper with stream ids", () => {
    expect(riemannConcepts).toHaveLength(10);
    expect(qwenConcepts).toHaveLength(10);
    expect(new Set(all.map((c) => c.id)).size).toBe(20);
    expect(new Set(all.map((c) => c.concept)).size).toBe(20);
    for (const c of riemannConcepts) {
      expect(c.id.startsWith("concept-riemann-")).toBe(true);
      expect(c.arxiv).toBe("2611.38136");
      expect(c.paperId).toBe("riemann-grh");
    }
    for (const c of qwenConcepts) {
      expect(c.id.startsWith("concept-qwen-")).toBe(true);
      expect(c.arxiv).toBe("2612.17856");
      expect(c.paperId).toBe("qwen4-35b-a3b");
    }
  });

  it("every concept carries explanation + section/page citation", () => {
    for (const c of all) {
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.explanation.length).toBeGreaterThan(40);
      expect(c.citation).toMatch(/§|Table|Figure|Abstract|Theorem/);
      expect(c.citation).toMatch(/p\.|pp\./);
      expect(c.template.id).toBe(c.id);
      expect(c.template.description).toContain(c.citation);
    }
  });

  it("Riemann scenes caption the proof as claimed / not peer-reviewed", () => {
    for (const c of riemannConcepts) {
      const scene = c.template.createScene({}, c.template.duration / 2);
      const caption = scene.nodes.find((n) => n.id === "caption");
      expect(caption?.kind).toBe("text");
      const str = caption?.kind === "text" ? caption.text : "";
      expect(str).toContain("CLAIMED");
      expect(str).toContain("not peer-reviewed");
      expect(c.template.texLabels({}).join(" ")).toContain("not peer-reviewed");
    }
  });
});

describe.each(all.map((c) => [c.id, c] as const))("concept %s", (_id, c) => {
  const tpl = c.template;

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
      const b = tpl.createScene({}, t);
      expect(isFrameScene(a)).toBe(true);
      expect(parseFrameScene(JSON.parse(JSON.stringify(a)))).toEqual(a);
      expect(b).toEqual(a);
      expect(a.nodes.length).toBeGreaterThan(3);
      expect(a.timeline.duration).toBe(tpl.duration);
      expect(a.params).toEqual(tpl.params);
      // Node ids unique within a scene.
      expect(new Set(a.nodes.map((n) => n.id)).size).toBe(a.nodes.length);
    }
  });

  it("slider extremes change the scene and stay valid", () => {
    const junk: Record<string, number> = {};
    for (const p of tpl.params) junk[p.key] = 1e9;
    expect(isFrameScene(tpl.createScene(junk, -5))).toBe(true);
    for (const p of tpl.params) junk[p.key] = -1e9;
    expect(isFrameScene(tpl.createScene(junk, 1e9))).toBe(true);
    expect(isFrameScene(tpl.createScene({ bogus: NaN }, NaN))).toBe(true);
    const lo: Record<string, number> = {};
    const hi: Record<string, number> = {};
    for (const p of tpl.params) {
      lo[p.key] = p.min;
      hi[p.key] = p.max;
    }
    expect(tpl.createScene(hi, tpl.duration / 2)).not.toEqual(
      tpl.createScene(lo, tpl.duration / 2),
    );
  });

  it("has KaTeX labels and tex nodes in-scene", () => {
    const labels = tpl.texLabels({});
    expect(labels.length).toBeGreaterThanOrEqual(2);
    for (const l of labels) expect(l.length).toBeGreaterThan(0);
    const scene = tpl.createScene({}, tpl.duration / 2);
    expect(scene.nodes.some((n) => n.kind === "tex")).toBe(true);
  });
});

describe("docs/concepts/riemann-qwen.json stays in sync", () => {
  it("lists exactly the exported concepts with citations", () => {
    const parsed: unknown = doc;
    const isRecord = (v: unknown): v is Record<string, unknown> =>
      typeof v === "object" && v !== null;
    const rows: readonly Record<string, unknown>[] =
      isRecord(parsed) && Array.isArray(parsed["concepts"])
        ? parsed["concepts"].filter(isRecord)
        : [];
    expect(rows.map((r) => r["id"])).toEqual(all.map((c) => c.id));
    for (const [i, c] of all.entries()) {
      expect(rows[i]?.["citation"]).toBe(c.citation);
      expect(rows[i]?.["arxiv"]).toBe(c.arxiv);
      expect(rows[i]?.["concept"]).toBe(c.concept);
    }
  });
});
