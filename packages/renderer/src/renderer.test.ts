import { describe, expect, it } from "vitest";
import {
  Canvas2dRenderer,
  FpsMeter,
  LruCache,
  PlaybackClock,
  applyMat3,
  determinant3,
  hashString,
  interpolateFromIdentity,
  multiplyMat3,
  rotationZ,
  sceneNeeds3d,
  stableStringify,
  texToHtml,
  texToPlainText,
  type CanvasLike,
  type CtxLike,
} from "./index.js";
import { isFrameScene, parseFrameScene, type SceneIR } from "@manimize/ir/frame";
import { defaultOrbit, orbitCameraPosition } from "./three.js";

const scene: SceneIR = {
  version: 1,
  id: "s",
  title: "S",
  bounds: { xMin: -5, xMax: 5, yMin: -3, yMax: 3 },
  timeline: { duration: 4, loop: true },
  nodes: [
    { id: "ax", kind: "axes", layer: "static", bounds: { xMin: -5, xMax: 5, yMin: -3, yMax: 3 } },
    {
      id: "p",
      kind: "plot",
      points: [
        [-5, 0],
        [0, 1],
        [5, 0],
      ],
      style: { stroke: "#58c4dd" },
    },
    { id: "t", kind: "tex", at: [-4, 2.4], tex: "\\theta_0 = 30^\\circ" },
  ],
};

describe("IR schema", () => {
  it("parses a valid scene and rejects junk", () => {
    expect(parseFrameScene(scene).id).toBe("s");
    expect(isFrameScene(scene)).toBe(true);
    expect(isFrameScene({ version: 2 })).toBe(false);
    expect(isFrameScene({ ...scene, nodes: [{ id: "x", kind: "nope" }] })).toBe(false);
    expect(isFrameScene({ ...scene, bounds: { xMin: 5, xMax: 5, yMin: 0, yMax: 1 } })).toBe(false);
  });
  it("sceneNeeds3d", () => {
    expect(sceneNeeds3d(scene)).toBe(false);
    expect(
      sceneNeeds3d({
        ...scene,
        nodes: [{ id: "c", kind: "cube3d", matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1] }],
      }),
    ).toBe(true);
  });
});

describe("PlaybackClock", () => {
  it("play/pause/seek/loop with injected time", () => {
    const c = new PlaybackClock(4, true);
    expect(c.tick(0)).toBe(0);
    c.play();
    expect(c.tick(1000)).toBe(0); // baseline
    // 100ms rAF-ish steps (clock clamps >250ms gaps as tab-switches)
    for (let i = 1; i <= 10; i++) c.tick(1000 + i * 100);
    expect(c.t).toBeCloseTo(1);
    c.pause();
    expect(c.tick(5000)).toBeCloseTo(1);
    c.seek(3.5);
    c.play();
    c.tick(6000);
    for (let i = 1; i <= 10; i++) c.tick(6000 + i * 100);
    expect(c.t).toBeCloseTo(0.5); // wrapped
  });
  it("non-loop ends and clamps; advance is deterministic", () => {
    const c = new PlaybackClock(2, false);
    c.play();
    for (let i = 0; i < 4; i++) c.advance(0.5);
    expect(c.t).toBe(2);
    expect(c.ended).toBe(true);
    expect(c.playing).toBe(false);
    c.play(); // restart from 0
    expect(c.t).toBe(0);
  });
  it("speed multiplies", () => {
    const c = new PlaybackClock(10);
    c.setSpeed(2);
    c.play();
    expect(c.advance(1)).toBe(2);
  });
});

describe("FpsMeter", () => {
  it("reports fps and p95", () => {
    const m = new FpsMeter();
    for (let i = 0; i <= 60; i++) m.frame(i * (1000 / 60));
    expect(m.fps).toBeGreaterThan(55);
    expect(m.fps).toBeLessThan(65);
    expect(m.p95FrameMs).toBeCloseTo(1000 / 60, 1);
    expect(m.frames).toBe(60);
  });
});

describe("cache", () => {
  it("stable stringify is key-order independent; hash differs on content", () => {
    expect(stableStringify({ b: 1, a: [2] })).toBe(stableStringify({ a: [2], b: 1 }));
    expect(hashString("a")).not.toBe(hashString("b"));
  });
  it("LRU evicts oldest and tracks hits", () => {
    const c = new LruCache<string, number>(2);
    c.set("a", 1);
    c.set("b", 2);
    expect(c.get("a")).toBe(1);
    c.set("c", 3); // evicts b (a was refreshed)
    expect(c.get("b")).toBeUndefined();
    expect(c.getOrCompute("c", () => 99)).toBe(3);
    expect(c.hits).toBeGreaterThan(0);
  });
});

describe("math", () => {
  it("rotation, multiply, determinant, identity interpolation", () => {
    const r = rotationZ(Math.PI / 2);
    const [x, y] = applyMat3(r, [1, 0, 0]);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(1);
    expect(determinant3(r)).toBeCloseTo(1);
    const rr = multiplyMat3(r, r);
    expect(applyMat3(rr, [1, 0, 0])[0]).toBeCloseTo(-1);
    expect(interpolateFromIdentity(r, 0)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    expect(interpolateFromIdentity(r, 1)).toEqual([...r]);
  });
  it("orbit camera sits at radius from target", () => {
    const o = defaultOrbit();
    const p = orbitCameraPosition(o);
    expect(Math.hypot(p[0], p[1], p[2])).toBeCloseTo(o.radius);
  });
});

describe("tex", () => {
  it("KaTeX renders and caches; plain-text fallback strips commands", () => {
    const html = texToHtml("x^2");
    expect(html).toContain("katex");
    expect(texToHtml("x^2")).toBe(html);
    expect(texToPlainText("\\theta_0 = 30^\\circ")).toBe("θ₀ = 30°");
  });
});

/* Recording fake canvas: verifies static layer is drawn once, then
 * composited (drawImage) while dynamic nodes redraw every frame. */
function fakeCanvas(): { canvas: CanvasLike; calls: string[] } {
  const calls: string[] = [];
  const ctx = new Proxy({} as CtxLike, {
    get: (_t, prop) => {
      if (typeof prop === "string" && !(prop in _t)) {
        return (..._args: unknown[]) => {
          calls.push(prop);
        };
      }
      return Reflect.get(_t, prop);
    },
    set: (t, prop, v) => Reflect.set(t, prop, v),
  });
  const canvas: CanvasLike = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  };
  return { canvas, calls };
}

describe("Canvas2dRenderer dirty layers", () => {
  it("redraws static once, composites after; dynamic change keeps cache", () => {
    const main = fakeCanvas();
    let layersCreated = 0;
    const r = new Canvas2dRenderer({
      createLayer: () => {
        layersCreated++;
        return fakeCanvas().canvas;
      },
      now: () => 0,
    });
    r.mount(main.canvas);
    r.resize(800, 450, 1);
    r.setScene(scene);
    r.render(0);
    r.render(0.1);
    r.render(0.2);
    expect(layersCreated).toBe(1);
    expect(r.stats().staticRedraws).toBe(1);
    expect(r.stats().staticCacheHits).toBe(2);
    expect(main.calls.filter((c) => c === "drawImage")).toHaveLength(3);

    // Dynamic-only change (plot points): static layer still cached.
    r.setScene({
      ...scene,
      nodes: scene.nodes.map((n) =>
        n.kind === "plot"
          ? {
              ...n,
              points: [
                [-5, 1],
                [5, 1],
              ] as const,
            }
          : n,
      ),
    });
    r.render(0.3);
    expect(layersCreated).toBe(1);

    // Static change (axes bounds): layer rebuilt.
    r.setScene({
      ...scene,
      nodes: scene.nodes.map((n) =>
        n.kind === "axes" ? { ...n, bounds: { xMin: -6, xMax: 6, yMin: -3, yMax: 3 } } : n,
      ),
    });
    r.render(0.4);
    expect(layersCreated).toBe(2);
    r.dispose();
  });
});
