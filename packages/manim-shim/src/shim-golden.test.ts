import { describe, expect, it } from "vitest";
import { pythonAvailable, runShim, sceneOf } from "./shim-test-helpers.js";

describe.skipIf(!pythonAvailable)("manim shim golden (CPython -> IR)", () => {
  it("axes + slider-bound plot + tex label", () => {
    const scene = sceneOf(`
from manim import *
class SineScene(Scene):
    def construct(self):
        axes = Axes(x_range=[-6.28, 6.28], y_range=[-1.4, 1.4], x_label="x", y_label="y")
        freq = ValueTracker(1, name="freq", min=0.2, max=4, step=0.1)
        curve = axes.plot(lambda x: sin(freq.get_value() * x), color=BLUE)
        label = MathTex(r"y = \\sin(\\omega x)").to_edge(UP)
        self.play(Create(axes), run_time=1)
        self.play(Create(curve), Write(label), run_time=2)
        self.wait(1)
`);
    expect(scene.id).toBe("sine-scene");
    expect(scene.timeline.duration).toBe(4);
    expect(scene.parameters).toEqual([
      { id: "freq", label: "freq", kind: "number", min: 0.2, max: 4, step: 0.1, default: 1 },
    ]);
    const plot = scene.nodes.find((node) => node.kind === "plot");
    expect(plot?.kind === "plot" && plot.expression).toBe("sin((freq * x))");
    expect(plot?.kind === "plot" && plot.domain).toEqual([-6.28, 6.28]);
    // Axes affine map rides on the transform; scale tracks must not clobber it.
    const scaleTrack = scene.timeline.tracks.find(
      (track) => track.targetId === plot?.id && track.property === "transform.scale.x",
    );
    expect(scaleTrack?.keyframes.at(-1)?.value).toBeCloseTo(10 / 12.56, 5);
    const tex = scene.nodes.find((node) => node.kind === "tex");
    expect(tex?.kind === "tex" && tex.latex).toBe("y = \\sin(\\omega x)");
  });

  it("shapes, Transform, animate, LaggedStart over a loop-built group", () => {
    const scene = sceneOf(`
class Bars(Scene):
    def construct(self):
        sq = Square(color=BLUE)
        circ = Circle(color=RED).shift(RIGHT * 2 + UP * 0.5)
        label = Text("hello").next_to(sq, DOWN)
        bars = VGroup(*[Rectangle(width=0.5, height=h, color=BLUE).shift(RIGHT * i * 0.7)
                        for i, h in enumerate([1, 2, 3])])
        self.play(FadeIn(sq, shift=DOWN), FadeIn(label))
        self.play(Transform(sq, circ))
        self.play(circ.animate.shift(UP))
        self.play(LaggedStart(*[Create(b) for b in bars._children], lag_ratio=0.2))
        self.wait(0.5)
`);
    expect(scene.nodes.map((node) => node.kind)).toEqual([
      "line",
      "text",
      "circle",
      "line",
      "line",
      "line",
    ]);
    expect(scene.timeline.duration).toBeCloseTo(1 + 1 + 1 + 1.4 + 0.5, 6);
    const circle = scene.nodes.find((node) => node.kind === "circle");
    const moveY = scene.timeline.tracks.find(
      (track) => track.targetId === circle?.id && track.property === "transform.position.y",
    );
    expect(moveY?.keyframes.at(-1)?.value).toBeCloseTo(1.5, 6);
  });

  it("always_redraw circle radius binds the tracker as a slider", () => {
    const scene = sceneOf(`
class Pulse(Scene):
    def construct(self):
        r = ValueTracker(1, name="radius", min=0.2, max=2)
        self.play(Create(always_redraw(lambda: Circle(radius=r, color=GREEN))))
`);
    const circle = scene.nodes.find((node) => node.kind === "circle");
    expect(circle?.kind === "circle" && circle.radius).toEqual({ param: "radius" });
    expect(scene.parameters.map((param) => param.id)).toEqual(["radius"]);
  });

  it("is deterministic: same code, same IR", () => {
    const code = `
class S(Scene):
    def construct(self):
        self.play(Create(Circle()), FadeIn(Text("x")))
`;
    expect(sceneOf(code)).toEqual(sceneOf(code));
  });

  it("unsupported feature raises structured error with alternatives", () => {
    const envelope = runShim(`
class S(Scene):
    def construct(self):
        self.add(Surface())
`);
    expect(envelope.ok).toBe(false);
    if (!envelope.ok) {
      expect(envelope.error.kind).toBe("unsupported");
      expect(envelope.error.feature).toBe("Surface");
      expect(envelope.error.alternatives.join(" ")).toContain("axes.plot");
    }
  });

  it("unknown manim name, tracker.animate, syntax, and no-scene errors", () => {
    const unknown = runShim(
      "class S(Scene):\n    def construct(self):\n        self.add(ParametricSurface())",
    );
    expect(!unknown.ok && unknown.error.kind).toBe("unsupported");
    const tracker = runShim(
      "class S(Scene):\n    def construct(self):\n        t = ValueTracker(0)\n        self.play(t.animate.set_value(1))",
    );
    expect(!tracker.ok && tracker.error.alternatives.join(" ")).toContain("slider");
    const syntax = runShim("class S(Scene)\n    pass");
    expect(!syntax.ok && syntax.error.kind).toBe("syntax");
    const empty = runShim("x = 1");
    expect(!empty.ok && empty.error.kind).toBe("no-scene");
  });
});
