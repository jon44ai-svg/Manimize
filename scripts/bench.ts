/**
 * Headless template frame-time benchmark (real templates since M1).
 *
 * Measures, per template and frame: pure (params, t) -> SceneIR sampling
 * plus Canvas2D draw-call issue into a no-op recording context (static
 * layer composited from cache exactly as in the browser). This is the JS
 * frame cost — GPU rasterization/compositing is not included and is
 * measured in-browser via the stage fps meter. The 3D template
 * (matrix-transform-3d) is scene-build only here (no headless GL); its
 * result is labelled as such.
 *
 * The SHA-256 checksum over each frame's IR JSON is the reproducibility
 * check: same template+params => same checksum, or frame evaluation is
 * nondeterministic and the timing is meaningless.
 *
 * Usage:
 *   bun scripts/bench.ts [--template pendulum|all] [--frames 300]
 *                        [--warmup 30] [--width 960] [--height 540]
 *                        [--budget-ms 16.7] [--json] [--no-fail]
 * Exit code 1 when p95 frame time exceeds the budget (unless --no-fail).
 * Requires built packages: use `bun run bench` (builds first).
 */
import { createHash } from "node:crypto";
import { Canvas2dRenderer, sceneNeeds3d, type CanvasLike, type CtxLike } from "@manimize/renderer";
import { defaultParams, templates, type Template } from "@manimize/templates";

export interface FrameStats {
  readonly min: number;
  readonly mean: number;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly max: number;
}

export interface BenchResult {
  readonly templateId: string;
  readonly mode: "canvas2d-draw" | "scene-build-only";
  readonly frames: number;
  readonly warmupFrames: number;
  readonly width: number;
  readonly height: number;
  readonly avgNodes: number;
  readonly frameMs: FrameStats;
  readonly budgetMs: number;
  readonly p95WithinBudget: boolean;
  readonly checksumSha256: string;
}

function percentile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1);
  return sorted[Math.max(0, index)] ?? 0;
}

export function summarize(samplesMs: readonly number[]): FrameStats {
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const total = sorted.reduce((sum, value) => sum + value, 0);
  return {
    min: sorted[0] ?? 0,
    mean: sorted.length === 0 ? 0 : total / sorted.length,
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    max: sorted[sorted.length - 1] ?? 0,
  };
}

/** No-op 2D context: measures draw-call issue cost, not rasterization. */
function fakeCanvas(width: number, height: number): CanvasLike {
  const ctx: CtxLike = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    fill() {},
    stroke() {},
    fillRect() {},
    fillText() {},
    setLineDash() {},
    drawImage() {},
    scale() {},
  };
  return { width, height, getContext: () => ctx };
}

export interface BenchOptions {
  readonly frames: number;
  readonly warmupFrames: number;
  readonly width: number;
  readonly height: number;
  readonly budgetMs: number;
}

export function benchTemplate(template: Template, options: BenchOptions): BenchResult {
  const params = defaultParams(template.params);
  const is3d = sceneNeeds3d(template.createScene(params, 0));
  const renderer = is3d ? null : new Canvas2dRenderer({ createLayer: (w, h) => fakeCanvas(w, h) });
  if (renderer !== null) {
    renderer.mount(fakeCanvas(options.width, options.height) as never);
    renderer.resize(options.width, options.height, 1);
  }
  const hash = createHash("sha256");
  const samples: number[] = [];
  let nodeTotal = 0;
  const totalFrames = options.warmupFrames + options.frames;
  for (let frame = 0; frame < totalFrames; frame++) {
    const t = (frame / totalFrames) * template.duration;
    const start = performance.now();
    const scene = template.createScene(params, t);
    if (renderer !== null) {
      renderer.setScene(scene);
      renderer.render(t, params);
    }
    const elapsed = performance.now() - start;
    if (frame >= options.warmupFrames) {
      samples.push(elapsed);
      nodeTotal += scene.nodes.length;
      hash.update(JSON.stringify(scene));
    }
  }
  renderer?.dispose();
  const frameMs = summarize(samples);
  return {
    templateId: template.id,
    mode: is3d ? "scene-build-only" : "canvas2d-draw",
    frames: options.frames,
    warmupFrames: options.warmupFrames,
    width: options.width,
    height: options.height,
    avgNodes: Math.round((nodeTotal / Math.max(1, options.frames)) * 10) / 10,
    frameMs,
    budgetMs: options.budgetMs,
    p95WithinBudget: frameMs.p95 <= options.budgetMs,
    checksumSha256: hash.digest("hex"),
  };
}

interface Cli extends BenchOptions {
  readonly templateIds: readonly string[];
  readonly json: boolean;
  readonly failOverBudget: boolean;
}

function parseArgs(argv: readonly string[]): Cli {
  const options: BenchOptions = {
    frames: 300,
    warmupFrames: 30,
    width: 960,
    height: 540,
    budgetMs: 16.7,
  };
  let templateIds: readonly string[] = templates.map((t) => t.id);
  let json = false;
  let failOverBudget = true;
  const num = (flag: string, value: string | undefined): number => {
    const parsed = Number(value);
    if (value === undefined || !Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`${flag} needs a positive number`);
    }
    return parsed;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    const next = argv[i + 1];
    switch (arg) {
      case "--template":
        if (next === undefined) throw new Error("--template needs an id or 'all'");
        templateIds = next === "all" ? templates.map((t) => t.id) : [next];
        i++;
        break;
      case "--frames":
        Object.assign(options, { frames: Math.floor(num(arg, next)) });
        i++;
        break;
      case "--warmup":
        Object.assign(options, { warmupFrames: Math.floor(num(arg, next)) });
        i++;
        break;
      case "--width":
        Object.assign(options, { width: Math.floor(num(arg, next)) });
        i++;
        break;
      case "--height":
        Object.assign(options, { height: Math.floor(num(arg, next)) });
        i++;
        break;
      case "--budget-ms":
        Object.assign(options, { budgetMs: num(arg, next) });
        i++;
        break;
      case "--json":
        json = true;
        break;
      case "--no-fail":
        failOverBudget = false;
        break;
      case "--help":
      case "-h":
        console.log(
          "bun scripts/bench.ts [--template <id|all>] [--frames N] [--warmup N] " +
            "[--width N] [--height N] [--budget-ms N] [--json] [--no-fail]\n" +
            `templates: ${templates.map((t) => t.id).join(", ")}`,
        );
        process.exit(0);
        break;
      default:
        throw new Error(`unknown argument: ${arg} (try --help)`);
    }
  }
  return { ...options, templateIds, json, failOverBudget };
}

function formatResult(result: BenchResult): string {
  const ms = (value: number): string => `${value.toFixed(3)}ms`;
  return [
    `${result.templateId} (${result.mode}): ${result.frames} frames ` +
      `${result.width}x${result.height}, avg ${result.avgNodes} nodes`,
    `  frame mean ${ms(result.frameMs.mean)}  p50 ${ms(result.frameMs.p50)}  ` +
      `p95 ${ms(result.frameMs.p95)}  p99 ${ms(result.frameMs.p99)}  max ${ms(result.frameMs.max)}`,
    `  budget p95<=${ms(result.budgetMs)}: ${result.p95WithinBudget ? "within" : "OVER"}`,
    `  sha256 ${result.checksumSha256}`,
  ].join("\n");
}

function main(): void {
  const cli = parseArgs(process.argv.slice(2));
  const results = cli.templateIds.map((id) => {
    const template = templates.find((t) => t.id === id);
    if (template === undefined) {
      throw new Error(`unknown template: ${id} (known: ${templates.map((t) => t.id).join(", ")})`);
    }
    return benchTemplate(template, cli);
  });
  if (cli.json) {
    console.log(JSON.stringify({ results }, null, 2));
  } else {
    for (const result of results) console.log(formatResult(result));
  }
  if (cli.failOverBudget && results.some((r) => !r.p95WithinBudget)) process.exit(1);
}

const invokedAs = process.argv[1] ?? "";
if (invokedAs.endsWith("bench.ts") || invokedAs.endsWith("bench.js")) main();
