/**
 * Headless template frame-time benchmark (M0 stub, stream C).
 *
 * Purpose: make the docs/OPTIMIZATION.md targets measurable from day one —
 * 60fps preview (16.7ms/frame), slider change <16ms, export >=2x realtime —
 * before the real renderer exists, and give the coordinator a stable seam
 * to plug it into.
 *
 * Integration contract (coordinator, M1 renderer core):
 *   1. Implement `TemplateFrameFn` over the real renderer port: given a
 *      frame index/time/params, evaluate one template frame headlessly
 *      (IR evaluation + geometry/tessellation; GPU submission/readback
 *      measured separately once a headless path exists) and return a
 *      deterministic numeric frame state.
 *   2. Register it in TEMPLATES below (or import this file and call
 *      runBenchmark from a renderer-owned bench entry) and flip
 *      `synthetic: false`. Until then results are labelled synthetic and
 *      must not be quoted as renderer performance.
 *   3. The SHA-256 checksum over quantized frame states is the
 *      reproducibility check (decision 2026-12-18: SHA-256 content-hash
 *      identity): same template+params+seed => same checksum, or the
 *      frame evaluation is nondeterministic and the timing is meaningless.
 *
 * Usage:
 *   bun scripts/bench.ts [--template pendulum|vector-field|all]
 *                        [--frames 300] [--warmup 30] [--fps 60]
 *                        [--width 1920] [--height 1080]
 *                        [--budget-ms 16.7] [--json] [--no-fail]
 * Exit code 1 when p95 frame time exceeds the budget (unless --no-fail),
 * so CI/nightly can gate on it once real templates are wired in.
 */
import { createHash } from 'node:crypto';

export interface FrameInput {
  readonly frame: number;
  readonly timeSec: number;
  readonly width: number;
  readonly height: number;
  /** Template parameters (the same values LLM-declared sliders would set). */
  readonly params: Readonly<Record<string, number>>;
}

/** Deterministic numeric snapshot of one evaluated frame, for checksumming. */
export type FrameState = readonly number[];

/** One template frame evaluation. Must be pure in `input` (seeded, no clock). */
export type TemplateFrameFn = (input: FrameInput) => FrameState;

export interface BenchTemplate {
  readonly id: string;
  readonly description: string;
  /** True until the coordinator wires the real renderer port (see header). */
  readonly synthetic: boolean;
  readonly params: Readonly<Record<string, number>>;
  readonly frame: TemplateFrameFn;
}

export interface BenchOptions {
  readonly frames: number;
  readonly warmupFrames: number;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly budgetMs: number;
}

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
  readonly synthetic: boolean;
  readonly frames: number;
  readonly warmupFrames: number;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly frameMs: FrameStats;
  readonly totalMs: number;
  readonly budgetMs: number;
  readonly p95WithinBudget: boolean;
  /** SHA-256 over quantized per-frame states, in frame order. */
  readonly checksumSha256: string;
}

const DEFAULT_OPTIONS: BenchOptions = {
  frames: 300,
  warmupFrames: 30,
  fps: 60,
  width: 1920,
  height: 1080,
  budgetMs: 16.7,
};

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

/** Quantize so insignificant float noise doesn't flip the checksum. */
function checksumFrame(hash: ReturnType<typeof createHash>, state: FrameState): void {
  for (const value of state) hash.update(value.toFixed(6));
  hash.update('\n');
}

export function runBenchmark(template: BenchTemplate, options: BenchOptions): BenchResult {
  const input = (frame: number): FrameInput => ({
    frame,
    timeSec: frame / options.fps,
    width: options.width,
    height: options.height,
    params: template.params,
  });

  // Warmup: JIT + caches, excluded from samples and checksum.
  for (let frame = 0; frame < options.warmupFrames; frame++) template.frame(input(frame));

  const hash = createHash('sha256');
  const samplesMs: number[] = [];
  const started = performance.now();
  for (let frame = 0; frame < options.frames; frame++) {
    const frameStart = performance.now();
    const state = template.frame(input(frame));
    samplesMs.push(performance.now() - frameStart);
    checksumFrame(hash, state);
  }
  const totalMs = performance.now() - started;
  const frameMs = summarize(samplesMs);

  return {
    templateId: template.id,
    synthetic: template.synthetic,
    frames: options.frames,
    warmupFrames: options.warmupFrames,
    fps: options.fps,
    width: options.width,
    height: options.height,
    frameMs,
    totalMs,
    budgetMs: options.budgetMs,
    p95WithinBudget: frameMs.p95 <= options.budgetMs,
    checksumSha256: hash.digest('hex'),
  };
}

/**
 * Synthetic stand-ins approximating template evaluation cost shape
 * (per-object trig/geometry in JS). NOT renderer measurements — see header.
 * TODO(coordinator/M1): replace with real templates via the renderer port
 * (pendulum, vector field, function plot, orbit, sorting bars, ...).
 */
const pendulum: BenchTemplate = {
  id: 'pendulum',
  description: 'Synthetic pendulum: RK4 integration + trail polyline points',
  synthetic: true,
  params: { length: 1.2, gravity: 9.81, damping: 0.02, trailPoints: 240 },
  frame: ({ frame, params }) => {
    const dt = 1 / 240;
    const length = params['length'] ?? 1;
    const gravity = params['gravity'] ?? 9.81;
    const damping = params['damping'] ?? 0;
    const trailPoints = Math.round(params['trailPoints'] ?? 0);
    let theta = 0.9;
    let omega = 0;
    const accel = (t: number, o: number): number =>
      -(gravity / length) * Math.sin(t) - damping * o;
    // Re-integrate from t=0 each frame: pure in frame index, like IR eval.
    for (let step = 0; step < frame * 4; step++) {
      const k1 = accel(theta, omega);
      const k2 = accel(theta + (omega * dt) / 2, omega + (k1 * dt) / 2);
      const k3 = accel(theta + (omega * dt) / 2, omega + (k2 * dt) / 2);
      const k4 = accel(theta + omega * dt, omega + k3 * dt);
      theta += omega * dt;
      omega += ((k1 + 2 * k2 + 2 * k3 + k4) / 6) * dt;
    }
    const state: number[] = [theta, omega];
    for (let i = 0; i < trailPoints; i++) {
      const a = theta - i * 0.002;
      state.push(Math.sin(a) * length, -Math.cos(a) * length);
    }
    return state;
  },
};

const vectorField: BenchTemplate = {
  id: 'vector-field',
  description: 'Synthetic vector field: grid of arrows + advected particles',
  synthetic: true,
  params: { gridX: 32, gridY: 18, particles: 512 },
  frame: ({ timeSec, params }) => {
    const gridX = Math.round(params['gridX'] ?? 0);
    const gridY = Math.round(params['gridY'] ?? 0);
    const particles = Math.round(params['particles'] ?? 0);
    const state: number[] = [];
    for (let y = 0; y < gridY; y++) {
      for (let x = 0; x < gridX; x++) {
        const u = Math.sin(x * 0.3 + timeSec) + Math.cos(y * 0.4 - timeSec * 0.7);
        const v = Math.cos(x * 0.25 - timeSec * 0.5) - Math.sin(y * 0.35 + timeSec);
        state.push(u, v);
      }
    }
    for (let i = 0; i < particles; i++) {
      // Deterministic pseudo-random seed per particle (no Math.random).
      const seed = Math.sin(i * 127.1) * 43758.5453;
      const frac = seed - Math.floor(seed);
      state.push(
        frac + 0.1 * Math.sin(timeSec + i),
        frac * frac + 0.1 * Math.cos(timeSec * 0.8 + i * 0.5),
      );
    }
    return state;
  },
};

export const TEMPLATES: readonly BenchTemplate[] = [pendulum, vectorField];

interface CliOptions extends BenchOptions {
  readonly templateIds: readonly string[];
  readonly json: boolean;
  readonly failOverBudget: boolean;
}

function parseArgs(argv: readonly string[]): CliOptions {
  const options: { -readonly [K in keyof BenchOptions]: BenchOptions[K] } = {
    ...DEFAULT_OPTIONS,
  };
  let templateIds: readonly string[] = TEMPLATES.map((t) => t.id);
  let json = false;
  let failOverBudget = true;

  const numberArg = (flag: string, value: string | undefined): number => {
    const parsed = Number(value);
    if (value === undefined || !Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`${flag} needs a positive number, got: ${value ?? '(missing)'}`);
    }
    return parsed;
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    switch (arg) {
      case '--template': {
        if (next === undefined) throw new Error('--template needs an id or "all"');
        templateIds = next === 'all' ? TEMPLATES.map((t) => t.id) : [next];
        i++;
        break;
      }
      case '--frames':
        options.frames = Math.round(numberArg(arg, next));
        i++;
        break;
      case '--warmup':
        options.warmupFrames = Math.round(numberArg(arg, next));
        i++;
        break;
      case '--fps':
        options.fps = numberArg(arg, next);
        i++;
        break;
      case '--width':
        options.width = Math.round(numberArg(arg, next));
        i++;
        break;
      case '--height':
        options.height = Math.round(numberArg(arg, next));
        i++;
        break;
      case '--budget-ms':
        options.budgetMs = numberArg(arg, next);
        i++;
        break;
      case '--json':
        json = true;
        break;
      case '--no-fail':
        failOverBudget = false;
        break;
      case '--help':
      case '-h':
        console.log(
          'bun scripts/bench.ts [--template <id|all>] [--frames N] [--warmup N] ' +
            '[--fps N] [--width N] [--height N] [--budget-ms N] [--json] [--no-fail]\n' +
            `templates: ${TEMPLATES.map((t) => t.id).join(', ')} (synthetic until M1)`,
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
  const lines = [
    `${result.templateId}${result.synthetic ? ' (synthetic stub)' : ''}: ` +
      `${result.frames} frames @${result.fps}fps ${result.width}x${result.height}`,
    `  frame mean ${ms(result.frameMs.mean)}  p50 ${ms(result.frameMs.p50)}  ` +
      `p95 ${ms(result.frameMs.p95)}  p99 ${ms(result.frameMs.p99)}  max ${ms(result.frameMs.max)}`,
    `  total ${ms(result.totalMs)} (incl. checksum)  budget p95<=${ms(result.budgetMs)}: ` +
      (result.p95WithinBudget ? 'within' : 'OVER'),
    `  sha256 ${result.checksumSha256}`,
  ];
  return lines.join('\n');
}

function main(): void {
  const cli = parseArgs(process.argv.slice(2));
  const selected = cli.templateIds.map((id) => {
    const template = TEMPLATES.find((t) => t.id === id);
    if (template === undefined) {
      throw new Error(
        `unknown template: ${id} (known: ${TEMPLATES.map((t) => t.id).join(', ')})`,
      );
    }
    return template;
  });
  const results = selected.map((template) => runBenchmark(template, cli));
  if (cli.json) {
    console.log(JSON.stringify({ results }, null, 2));
  } else {
    for (const result of results) console.log(formatResult(result));
    if (results.some((r) => r.synthetic)) {
      console.log('note: synthetic templates — not renderer performance (see file header).');
    }
  }
  if (cli.failOverBudget && results.some((r) => !r.p95WithinBudget)) process.exit(1);
}

// Run as CLI only; importing this module (tests/coordinator) has no side effects.
const invokedAs = process.argv[1] ?? '';
if (invokedAs.endsWith('bench.ts') || invokedAs.endsWith('bench.js')) main();
