import { dynamicNodesOf, staticLayerKey, staticNodesOf } from "./cache.js";
import { FpsMeter } from "./fps.js";
import type { Bounds, ParamValues, SceneIR, SceneNode, Style, Vec2 } from "@manimize/ir/frame";
import type { RenderStats, RendererPort } from "./port.js";
import { texToPlainText } from "./tex.js";

/**
 * Canvas2D adapter. World units, y-up, uniform scale (equal aspect),
 * letterboxed to fit scene.bounds.
 *
 * Dirty-layer basics: `layer:"static"` nodes (+ background) render once
 * into an offscreen canvas keyed by content hash + size; each frame
 * composites that layer and draws only dynamic nodes. A slider that moves
 * only dynamic nodes never repaints axes/grid.
 *
 * The canvas/context are structural types so unit tests can inject a
 * recording fake — no DOM needed.
 */
export interface CtxLike {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  save(): void;
  restore(): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  closePath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  setLineDash(dash: readonly number[]): void;
  drawImage(image: CanvasLike, dx: number, dy: number): void;
  scale(x: number, y: number): void;
}

export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: "2d"): CtxLike | null;
}

export interface Canvas2dOptions {
  /** Padding around world bounds, CSS px. */
  readonly padding?: number;
  /** Injectable for tests / OffscreenCanvas. */
  readonly createLayer?: (width: number, height: number) => CanvasLike;
  /**
   * Draw `tex` nodes with the plain-text fallback (default true, for
   * headless/export). Hosts that typeset KaTeX in a DOM overlay pass
   * false so labels are not drawn twice.
   */
  readonly drawTex?: boolean;
  readonly now?: () => number;
}

const DEFAULT_BG = "#0f1115";
const DEFAULT_FG = "#e8eaf0";
const GRID = "rgba(232,234,240,0.10)";
const AXIS = "rgba(232,234,240,0.55)";

interface Transform {
  readonly scale: number;
  readonly ox: number;
  readonly oy: number;
}

export class Canvas2dRenderer implements RendererPort {
  readonly kind = "canvas2d" as const;
  readonly #padding: number;
  readonly #createLayer: (w: number, h: number) => CanvasLike;
  readonly #now: () => number;
  readonly #drawTex: boolean;
  readonly #fps = new FpsMeter();
  #canvas: CanvasLike | null = null;
  #ctx: CtxLike | null = null;
  #scene: SceneIR | null = null;
  #cssW = 800;
  #cssH = 450;
  #dpr = 1;
  #staticLayer: CanvasLike | null = null;
  #staticKey = "";
  #frames = 0;
  #staticRedraws = 0;
  #staticHits = 0;

  constructor(options: Canvas2dOptions = {}) {
    this.#padding = options.padding ?? 40;
    this.#createLayer =
      options.createLayer ??
      ((w, h) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        return c as unknown as CanvasLike;
      });
    this.#now = options.now ?? (() => performance.now());
    this.#drawTex = options.drawTex ?? true;
  }

  mount(canvas: HTMLCanvasElement | CanvasLike): void {
    this.#canvas = canvas as CanvasLike;
    this.#ctx = this.#canvas.getContext("2d");
    if (!this.#ctx) throw new Error("Canvas2D context unavailable");
    this.#applySize();
  }

  setScene(scene: SceneIR): void {
    this.#scene = scene;
    // Static-layer invalidation is by content hash at render time, so an
    // identical static layer survives a param change for free.
  }

  resize(cssWidth: number, cssHeight: number, dpr = 1): void {
    this.#cssW = Math.max(1, cssWidth);
    this.#cssH = Math.max(1, cssHeight);
    this.#dpr = Math.max(1, dpr);
    this.#applySize();
  }

  #applySize(): void {
    if (!this.#canvas) return;
    this.#canvas.width = Math.round(this.#cssW * this.#dpr);
    this.#canvas.height = Math.round(this.#cssH * this.#dpr);
  }

  render(_t: number, _params?: ParamValues): void {
    const ctx = this.#ctx;
    const scene = this.#scene;
    if (!ctx || !scene || !this.#canvas) return;
    const start = this.#now();
    const tr = this.#transform(scene.bounds);

    const key = staticLayerKey(scene, this.#canvas.width, this.#canvas.height, this.#dpr);
    if (key !== this.#staticKey || !this.#staticLayer) {
      this.#staticLayer = this.#createLayer(this.#canvas.width, this.#canvas.height);
      const lctx = this.#staticLayer.getContext("2d");
      if (lctx) {
        lctx.save();
        lctx.scale(this.#dpr, this.#dpr);
        lctx.fillStyle = scene.background ?? DEFAULT_BG;
        lctx.fillRect(0, 0, this.#cssW, this.#cssH);
        for (const node of staticNodesOf(scene)) this.#draw(lctx, tr, node);
        lctx.restore();
      }
      this.#staticKey = key;
      this.#staticRedraws++;
    } else {
      this.#staticHits++;
    }

    ctx.save();
    ctx.scale(this.#dpr, this.#dpr);
    // drawImage in device px: undo the dpr scale for the composite.
    ctx.save();
    ctx.scale(1 / this.#dpr, 1 / this.#dpr);
    ctx.drawImage(this.#staticLayer, 0, 0);
    ctx.restore();
    for (const node of dynamicNodesOf(scene)) this.#draw(ctx, tr, node);
    ctx.restore();

    this.#frames++;
    this.#fps.record(Math.max(0.01, this.#now() - start));
  }

  stats(): RenderStats {
    return {
      fps: this.#fps.fps,
      p95FrameMs: this.#fps.p95FrameMs,
      framesRendered: this.#frames,
      staticRedraws: this.#staticRedraws,
      staticCacheHits: this.#staticHits,
      backend: "canvas2d",
    };
  }

  dispose(): void {
    this.#canvas = null;
    this.#ctx = null;
    this.#scene = null;
    this.#staticLayer = null;
    this.#staticKey = "";
  }

  #transform(b: Bounds): Transform {
    const availW = Math.max(1, this.#cssW - this.#padding * 2);
    const availH = Math.max(1, this.#cssH - this.#padding * 2);
    const scale = Math.min(availW / (b.xMax - b.xMin), availH / (b.yMax - b.yMin));
    const cx = (b.xMin + b.xMax) / 2;
    const cy = (b.yMin + b.yMax) / 2;
    return { scale, ox: this.#cssW / 2 - cx * scale, oy: this.#cssH / 2 + cy * scale };
  }

  #draw(ctx: CtxLike, tr: Transform, node: SceneNode): void {
    const X = (p: Vec2): [number, number] => [tr.ox + p[0] * tr.scale, tr.oy - p[1] * tr.scale];
    const s: Style = node.style ?? {};
    ctx.save();
    ctx.globalAlpha = s.opacity ?? 1;
    ctx.strokeStyle = s.stroke ?? DEFAULT_FG;
    ctx.fillStyle = s.fill ?? s.stroke ?? DEFAULT_FG;
    ctx.lineWidth = s.width ?? 2;
    ctx.setLineDash(s.dash ?? []);

    switch (node.kind) {
      case "axes":
        this.#drawAxes(ctx, tr, node.bounds, node);
        break;
      case "plot": {
        if (node.points.length < 2) break;
        if (node.fillToZero) {
          ctx.beginPath();
          const [x0] = X(node.points[0] ?? [0, 0]);
          const [, yZero] = X([0, 0]);
          ctx.moveTo(x0, yZero);
          for (const p of node.points) {
            const [x, y] = X(p);
            ctx.lineTo(x, y);
          }
          const [x1] = X(node.points[node.points.length - 1] ?? [0, 0]);
          ctx.lineTo(x1, yZero);
          ctx.closePath();
          ctx.globalAlpha = (s.opacity ?? 1) * 0.35;
          ctx.fill();
          ctx.globalAlpha = s.opacity ?? 1;
        }
        ctx.beginPath();
        node.points.forEach((p, i) => {
          const [x, y] = X(p);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        break;
      }
      case "line": {
        const [x0, y0] = X(node.from);
        const [x1, y1] = X(node.to);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        break;
      }
      case "vector": {
        const [x0, y0] = X(node.from);
        const [x1, y1] = X(node.to);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const head = 10;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(ang - 0.42), y1 - head * Math.sin(ang - 0.42));
        ctx.lineTo(x1 - head * Math.cos(ang + 0.42), y1 - head * Math.sin(ang + 0.42));
        ctx.closePath();
        ctx.fill();
        if (node.label) this.#label(ctx, node.label, x1 + 8, y1 - 8, s);
        break;
      }
      case "point": {
        const [x, y] = X(node.at);
        ctx.beginPath();
        ctx.arc(x, y, node.radius ?? 5, 0, Math.PI * 2);
        ctx.fill();
        if (node.label) this.#label(ctx, node.label, x + 9, y - 9, s);
        break;
      }
      case "circle": {
        const [x, y] = X(node.center);
        ctx.beginPath();
        ctx.arc(x, y, node.radius * tr.scale, 0, Math.PI * 2);
        if (s.fill) ctx.fill();
        ctx.stroke();
        break;
      }
      case "particles": {
        for (const p of node.items) {
          const [x, y] = X(p.at);
          ctx.globalAlpha = (s.opacity ?? 1) * (p.opacity ?? 1);
          ctx.fillStyle = p.color ?? s.fill ?? DEFAULT_FG;
          ctx.beginPath();
          ctx.arc(x, y, p.radius ?? 3, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case "bars": {
        const { bounds: b, items } = node;
        if (items.length === 0) break;
        const slot = (b.xMax - b.xMin) / items.length;
        const barW = slot * 0.72;
        items.forEach((bar, i) => {
          const xWorld = b.xMin + slot * i + (slot - barW) / 2;
          const [x, yTop] = X([xWorld, Math.max(0, bar.value)]);
          const [, yBase] = X([xWorld, Math.min(0, bar.value)]);
          ctx.globalAlpha = bar.highlighted ? 1 : 0.82;
          ctx.fillStyle = bar.color ?? s.fill ?? "#58c4dd";
          ctx.fillRect(x, yTop, barW * tr.scale, Math.max(1, yBase - yTop));
          if (node.valueLabels) {
            ctx.fillStyle = DEFAULT_FG;
            this.#label(ctx, String(bar.value), x + (barW * tr.scale) / 2, yTop - 6, s, "center");
          }
          if (bar.label) {
            ctx.fillStyle = DEFAULT_FG;
            this.#label(ctx, bar.label, x + (barW * tr.scale) / 2, yBase + 16, s, "center");
          }
        });
        break;
      }
      case "rect": {
        const [x, y] = X([node.at[0] - node.width / 2, node.at[1] + node.height / 2]);
        const w = node.width * tr.scale;
        const h = node.height * tr.scale;
        if (s.fill) ctx.fillRect(x, y, w, h);
        if (s.stroke) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + w, y);
          ctx.lineTo(x + w, y + h);
          ctx.lineTo(x, y + h);
          ctx.closePath();
          ctx.stroke();
        }
        break;
      }
      case "text": {
        const [x, y] = X(node.at);
        this.#label(ctx, node.text, x, y, s, node.align ?? "left");
        break;
      }
      case "tex": {
        if (!this.#drawTex) break;
        const [x, y] = X(node.at);
        ctx.font = `italic ${s.fontSize ?? 20}px Georgia, 'Times New Roman', serif`;
        ctx.fillStyle = s.fill ?? DEFAULT_FG;
        ctx.textAlign = node.align ?? "left";
        ctx.textBaseline = "middle";
        ctx.fillText(texToPlainText(node.tex), x, y);
        break;
      }
      case "grid3d":
      case "cube3d":
      case "axes3d":
      case "surface3d":
      case "points3d":
      case "line3d":
      case "vector3d":
      case "curve3d":
      case "solid3d":
        break; // 3D kinds belong to the Three adapter (underlay).
    }
    ctx.restore();
  }

  #label(
    ctx: CtxLike,
    text: string,
    x: number,
    y: number,
    s: Style,
    align: CanvasTextAlign = "left",
  ): void {
    ctx.font = `${s.fontSize ?? 15}px system-ui, sans-serif`;
    ctx.fillStyle = s.fill ?? DEFAULT_FG;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  #drawAxes(
    ctx: CtxLike,
    tr: Transform,
    b: Bounds,
    node: Extract<SceneNode, { kind: "axes" }>,
  ): void {
    const X = (x: number, y: number): [number, number] => [
      tr.ox + x * tr.scale,
      tr.oy - y * tr.scale,
    ];
    const step = node.tickStep ?? niceStep(Math.max(b.xMax - b.xMin, b.yMax - b.yMin) / 8);
    if (node.grid !== false) {
      ctx.strokeStyle = GRID;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.ceil(b.xMin / step) * step; x <= b.xMax; x += step) {
        const [sx, sy0] = X(x, b.yMin);
        const [, sy1] = X(x, b.yMax);
        ctx.moveTo(sx, sy0);
        ctx.lineTo(sx, sy1);
      }
      for (let y = Math.ceil(b.yMin / step) * step; y <= b.yMax; y += step) {
        const [sx0, sy] = X(b.xMin, y);
        const [sx1] = X(b.xMax, y);
        ctx.moveTo(sx0, sy);
        ctx.lineTo(sx1, sy);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = AXIS;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (b.yMin <= 0 && b.yMax >= 0) {
      const [x0, y] = X(b.xMin, 0);
      const [x1] = X(b.xMax, 0);
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    if (b.xMin <= 0 && b.xMax >= 0) {
      const [x, y0] = X(0, b.yMin);
      const [, y1] = X(0, b.yMax);
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    ctx.stroke();
    // Tick labels (skip 0 to reduce clutter at the origin).
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillStyle = "rgba(232,234,240,0.65)";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let x = Math.ceil(b.xMin / step) * step; x <= b.xMax; x += step) {
      if (Math.abs(x) < step / 2) continue;
      const [sx, sy] = X(x, 0);
      ctx.fillText(formatTick(x), sx, sy + 4);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let y = Math.ceil(b.yMin / step) * step; y <= b.yMax; y += step) {
      if (Math.abs(y) < step / 2) continue;
      const [sx, sy] = X(0, y);
      ctx.fillText(formatTick(y), sx - 5, sy);
    }
    if (node.xLabel) {
      const [sx, sy] = X(b.xMax, 0);
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(node.xLabel, sx, sy - 4);
    }
    if (node.yLabel) {
      const [sx, sy] = X(0, b.yMax);
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(node.yLabel, sx + 5, sy);
    }
  }
}

function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(raw));
  const frac = raw / pow;
  return (frac < 1.5 ? 1 : frac < 3.5 ? 2 : frac < 7.5 ? 5 : 10) * pow;
}

function formatTick(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, "");
}
