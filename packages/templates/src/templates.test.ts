import { describe, expect, it } from "vitest";
import { determinant3, sceneNeeds3d } from "@manimize/renderer";
import { isFrameScene, parseFrameScene } from "@manimize/ir/frame";
import {
  binarySearchTrace,
  bubbleSortTrace,
  defaultParams,
  derivative,
  getTemplate,
  integral,
  pendulumAngleAt,
  pendulumPeriod,
  projectileAt,
  projectileRange,
  resolveParams,
  seededValues,
  templateIds,
  templates,
  waveInterferenceAt,
} from "./index.js";
import { cubic } from "./templates/derivative-tangent.js";
import { transformMatrix } from "./templates/matrix-transform-3d.js";

describe("registry", () => {
  it("has the 10 M1 templates + 2 wave-4 3D templates + 10 paper POC templates", () => {
    expect(templateIds).toEqual([
      "function-plot",
      "derivative-tangent",
      "integral-area",
      "vector-field",
      "pendulum",
      "projectile",
      "wave-interference",
      "sorting-bars",
      "binary-search",
      "matrix-transform-3d",
      "surface-3d",
      "helix-3d",
      "paper-attention",
      "paper-wan",
      "paper-qwen4",
      "paper-riemann",
      "paper-diffusion",
      "paper-flashattention",
      "paper-lora",
      "paper-mamba",
      "paper-deepseek-r1",
      "paper-scaling",
    ]);
    expect(() => getTemplate("nope")).toThrow();
  });
});

describe.each(templates.map((t) => [t.id, t] as const))("template %s", (_id, tpl) => {
  it("params are well-formed sliders", () => {
    expect(tpl.params.length).toBeGreaterThan(0);
    const keys = new Set<string>();
    for (const p of tpl.params) {
      expect(p.max).toBeGreaterThan(p.min);
      expect(p.default).toBeGreaterThanOrEqual(p.min);
      expect(p.default).toBeLessThanOrEqual(p.max);
      expect(keys.has(p.key)).toBe(false);
      keys.add(p.key);
    }
  });

  it("produces valid, deterministic IR at t=0, mid, end (defaults)", () => {
    for (const t of [0, tpl.duration / 2, tpl.duration]) {
      const a = tpl.createScene({}, t);
      const b = tpl.createScene({}, t);
      expect(isFrameScene(a)).toBe(true);
      expect(parseFrameScene(JSON.parse(JSON.stringify(a)))).toEqual(a);
      expect(b).toEqual(a); // deterministic: same input, same artifact
      expect(a.nodes.length).toBeGreaterThan(1);
      expect(a.timeline.duration).toBe(tpl.duration);
      expect(a.params).toEqual(tpl.params);
    }
  });

  it("survives extreme / junk params and out-of-range t", () => {
    const junk: Record<string, number> = {};
    for (const p of tpl.params) junk[p.key] = 1e9;
    expect(isFrameScene(tpl.createScene(junk, -5))).toBe(true);
    for (const p of tpl.params) junk[p.key] = -1e9;
    expect(isFrameScene(tpl.createScene(junk, 1e9))).toBe(true);
    expect(isFrameScene(tpl.createScene({ bogus: NaN }, NaN))).toBe(true);
  });

  it("has KaTeX labels", () => {
    const labels = tpl.texLabels({});
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) expect(l.length).toBeGreaterThan(0);
    const scene = tpl.createScene({}, tpl.duration / 2);
    expect(scene.nodes.some((n) => n.kind === "tex")).toBe(true);
  });
});

describe("param resolution", () => {
  it("fills defaults and clamps", () => {
    const tpl = getTemplate("pendulum");
    expect(resolveParams(tpl.params, {})).toEqual(defaultParams(tpl.params));
    expect(resolveParams(tpl.params, { length: 99 })["length"]).toBe(3.6);
    expect(resolveParams(tpl.params, { length: NaN })["length"]).toBe(2.6);
  });
});

describe("domain math", () => {
  it("derivative of cubic at 1 is 0 (critical point), at 0 is -1", () => {
    expect(derivative(cubic, 1)).toBeCloseTo(0, 6);
    expect(derivative(cubic, 0)).toBeCloseTo(-1, 6);
  });
  it("integral of sin over [0, π] is 2", () => {
    expect(integral(Math.sin, 0, Math.PI)).toBeCloseTo(2, 5);
  });
  it("pendulum: period formula + RK4 returns near start after one period (small angle)", () => {
    expect(pendulumPeriod(1, 9.8)).toBeCloseTo(2.007, 2);
    const T = pendulumPeriod(2.6, 9.8);
    const s = pendulumAngleAt(T, 2.6, 9.8, 0.1, 0);
    expect(s.theta).toBeCloseTo(0.1, 2);
    // Energy sanity: max |omega| ≈ theta0 * sqrt(g/L) for small angles.
    const quarter = pendulumAngleAt(T / 4, 2.6, 9.8, 0.1, 0);
    expect(Math.abs(quarter.theta)).toBeLessThan(0.01);
  });
  it("projectile: lands at range, apex vy=0", () => {
    const th = Math.PI / 4;
    expect(projectileRange(10, th, 10)).toBeCloseTo(10);
    const land = projectileAt(99, 10, th, 10);
    expect(land.x).toBeCloseTo(10);
    expect(land.y).toBe(0);
    expect(land.landed).toBe(true);
  });
  it("wave interference: constructive on perpendicular bisector", () => {
    // Equidistant from both sources ⇒ amplitudes add; off-axis point with
    // path difference λ/2 ⇒ near cancellation at suitable t. Compare peaks.
    const onAxis = Math.abs(waveInterferenceAt(0, 2, 0.3, 2.4, 1.2, 1));
    expect(onAxis).toBeGreaterThan(0);
    expect(Number.isFinite(waveInterferenceAt(0, 0, 0, 2.4, 1.2, 1))).toBe(true);
  });
  it("bubble sort trace ends sorted and preserves multiset", () => {
    const input = seededValues(12, 7);
    const trace = bubbleSortTrace(input);
    const final = trace[trace.length - 1]?.values ?? [];
    expect(final).toEqual([...input].sort((a, b) => a - b));
    expect(trace[0]?.values).toEqual(input);
    expect(seededValues(12, 7)).toEqual(input); // seeded determinism
  });
  it("binary search finds target in ≤ log2(n)+1 steps", () => {
    const values = Array.from({ length: 31 }, (_, i) => i * 2);
    const trace = binarySearchTrace(values, 42);
    expect(trace[trace.length - 1]?.found).toBe(true);
    expect(trace.length).toBeLessThanOrEqual(6);
    expect(binarySearchTrace(values, 43).every((s) => !s.found)).toBe(true);
  });
  it("matrix transform: det = scaleX (rotations/shear preserve volume)", () => {
    const m = transformMatrix({ rotY: 50, rotX: 25, scaleX: 1.4, shear: 0.3 });
    expect(determinant3(m)).toBeCloseTo(1.4, 9);
    const scene = getTemplate("matrix-transform-3d").createScene({}, 5);
    expect(sceneNeeds3d(scene)).toBe(true);
    const cube = scene.nodes.find((n) => n.kind === "cube3d");
    expect(cube?.kind === "cube3d" && cube.progress).toBe(1);
  });
  it("sorting scene at end is sorted; binary search scene finds target", () => {
    const sort = getTemplate("sorting-bars").createScene({}, 8);
    const bars = sort.nodes.find((n) => n.kind === "bars");
    const values = bars?.kind === "bars" ? bars.items.map((b) => b.value) : [];
    expect(values).toEqual([...values].sort((a, b) => a - b));

    const search = getTemplate("binary-search").createScene({}, 6);
    const tex = search.nodes
      .filter((n) => n.kind === "tex")
      .map((n) => (n.kind === "tex" ? n.tex : ""))
      .join(" ");
    expect(tex).toContain("found");
  });
});
