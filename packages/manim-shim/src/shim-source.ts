import { SHIM_CHUNK_ANIMATIONS } from "./shim/chunk-animations.js";
import { SHIM_CHUNK_AXES } from "./shim/chunk-axes.js";
import { SHIM_CHUNK_CORE } from "./shim/chunk-core.js";
import { SHIM_CHUNK_MOBJECT } from "./shim/chunk-mobject.js";
import { SHIM_CHUNK_NODE } from "./shim/chunk-node.js";
import { SHIM_CHUNK_POSITION } from "./shim/chunk-position.js";
import { SHIM_CHUNK_RUN } from "./shim/chunk-run.js";
import { SHIM_CHUNK_SCENE } from "./shim/chunk-scene.js";
import { SHIM_CHUNK_SHAPES } from "./shim/chunk-shapes.js";
import { SHIM_CHUNK_TEXT } from "./shim/chunk-text.js";
import { SHIM_CHUNK_TRACKER } from "./shim/chunk-tracker.js";
import { SHIM_CHUNK_TRANSFORM } from "./shim/chunk-transform.js";

/**
 * The Manim-like Python shim as one source string, assembled from
 * lint-sized chunks in dependency order. A sandbox runner execs this
 * in a fresh namespace, then calls __manimize_run__(userCode).
 * Coverage contract: docs/MANIM-SHIM.md.
 */
export const MANIM_SHIM_SOURCE: string = [
  SHIM_CHUNK_CORE,
  SHIM_CHUNK_TRACKER,
  SHIM_CHUNK_MOBJECT,
  SHIM_CHUNK_POSITION,
  SHIM_CHUNK_NODE,
  SHIM_CHUNK_SHAPES,
  SHIM_CHUNK_TEXT,
  SHIM_CHUNK_AXES,
  SHIM_CHUNK_ANIMATIONS,
  SHIM_CHUNK_TRANSFORM,
  SHIM_CHUNK_SCENE,
  SHIM_CHUNK_RUN,
].join("\n");

/**
 * Compact shim API summary for the LLM system prompt. Single source of
 * truth: packages/llm embeds this verbatim when the python envelope
 * kind is enabled; keep it in sync with the shim and MANIM-SHIM.md.
 */
export const MANIM_SHIM_PROMPT_SUMMARY: string = [
  "Python escape hatch: a Manim-like subset (not real Manim) that compiles to Scene IR.",
  "Define one Scene subclass: class MyScene(Scene): def construct(self): ... Names are pre-imported (from manim import * also works); np and math are available.",
  "Mobjects: Axes(x_range=[-5,5], y_range=[-3,3]), axes.plot(lambda x: sin(x)) or axes.plot('sin(x)'), FunctionGraph(fn, x_range), Circle(radius), Dot(point), Square, Rectangle, Line, Arrow, Vector, Polygon, Triangle, Ellipse, Arc, Text('...'), MathTex(r'...'), VGroup(...).",
  "Position/style: shift/move_to/next_to(mob, RIGHT)/to_edge/to_corner/scale/rotate/set_color/set_fill/set_stroke/set_opacity; colors BLUE GREEN YELLOW RED PURPLE ORANGE PINK WHITE or hex.",
  "Scene: self.add(mob), self.play(Create(mob), run_time=2), self.wait(1), self.remove(mob). Animations: Create, Write, FadeIn(mob, shift=DOWN), FadeOut, GrowFromCenter, Indicate, Transform(a, b), LaggedStart(...), AnimationGroup(...), mob.animate.shift(RIGHT)/move_to/scale/set_opacity.",
  "Sliders: t = ValueTracker(1, name='freq', min=0.2, max=4) then bind it in a plot lambda (axes.plot(lambda x: sin(t.get_value()*x))), Circle(radius=t), or font_size=t; always_redraw(lambda: ...) evaluates once with those bindings.",
  "Plot lambdas are traced symbolically: use sin/cos/exp/log/sqrt or np.sin, never math.sin, and no conditionals on x.",
  "Unsupported features raise a structured error listing alternatives (3D, images, tables, Rotate, tracker.animate.set_value, slider-bound positions). Prefer the scene envelope; use python only when code is genuinely clearer (loops building many mobjects, computed geometry).",
].join("\n");
