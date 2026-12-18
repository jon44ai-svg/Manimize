/**
 * FPS meter: ring buffer of frame durations + EMA. Feed it rAF timestamps
 * via `frame(nowMs)` or explicit durations via `record(ms)`.
 * Pure — no timers of its own.
 */
export class FpsMeter {
  readonly #capacity: number;
  readonly #samples: number[] = [];
  #emaMs = 0;
  #lastMs: number | null = null;
  #frames = 0;

  constructor(capacity = 120) {
    this.#capacity = Math.max(1, Math.floor(capacity));
  }

  frame(nowMs: number): void {
    if (this.#lastMs !== null) this.record(nowMs - this.#lastMs);
    this.#lastMs = nowMs;
  }

  record(frameMs: number): void {
    if (!(frameMs > 0) || !Number.isFinite(frameMs)) return;
    this.#frames++;
    this.#samples.push(frameMs);
    if (this.#samples.length > this.#capacity) this.#samples.shift();
    this.#emaMs = this.#emaMs === 0 ? frameMs : this.#emaMs * 0.9 + frameMs * 0.1;
  }

  get frames(): number {
    return this.#frames;
  }
  /** Smoothed fps (EMA of frame time). 0 before any sample. */
  get fps(): number {
    return this.#emaMs > 0 ? 1000 / this.#emaMs : 0;
  }
  get meanFrameMs(): number {
    if (this.#samples.length === 0) return 0;
    return this.#samples.reduce((a, b) => a + b, 0) / this.#samples.length;
  }
  /** p95 frame time — the jank number that matters for the 60fps target. */
  get p95FrameMs(): number {
    if (this.#samples.length === 0) return 0;
    const sorted = [...this.#samples].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
  }
  reset(): void {
    this.#samples.length = 0;
    this.#emaMs = 0;
    this.#lastMs = null;
    this.#frames = 0;
  }
}
