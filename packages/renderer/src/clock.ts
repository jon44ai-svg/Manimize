import { clamp } from "./math.js";

/**
 * Playback clock. Pure / injectable: callers pass timestamps, so tests and
 * the deterministic exporter (fixed-timestep frames) don't need real time.
 *
 * - Interactive: `tick(nowMs)` from requestAnimationFrame.
 * - Export: `advance(1/fps)` repeatedly — bit-reproducible t sequence.
 */
export class PlaybackClock {
  #duration: number;
  #loop: boolean;
  #t = 0;
  #playing = false;
  #speed = 1;
  #lastMs: number | null = null;

  constructor(duration: number, loop = true) {
    if (!(duration > 0)) throw new RangeError("duration must be > 0");
    this.#duration = duration;
    this.#loop = loop;
  }

  get t(): number {
    return this.#t;
  }
  get duration(): number {
    return this.#duration;
  }
  get playing(): boolean {
    return this.#playing;
  }
  get speed(): number {
    return this.#speed;
  }
  /** Normalized progress 0..1. */
  get progress(): number {
    return this.#t / this.#duration;
  }
  get ended(): boolean {
    return !this.#loop && this.#t >= this.#duration;
  }

  setDuration(duration: number, loop?: boolean): void {
    if (!(duration > 0)) throw new RangeError("duration must be > 0");
    this.#duration = duration;
    if (loop !== undefined) this.#loop = loop;
    this.#t = clamp(this.#t, 0, duration);
  }

  play(): void {
    if (this.ended) this.#t = 0;
    this.#playing = true;
    this.#lastMs = null; // avoid a jump on resume
  }
  pause(): void {
    this.#playing = false;
    this.#lastMs = null;
  }
  toggle(): boolean {
    if (this.#playing) this.pause();
    else this.play();
    return this.#playing;
  }
  seek(t: number): number {
    this.#t = clamp(t, 0, this.#duration);
    return this.#t;
  }
  setSpeed(speed: number): void {
    if (!(speed > 0)) throw new RangeError("speed must be > 0");
    this.#speed = speed;
  }

  /** Advance by an explicit dt in seconds (export / tests). */
  advance(dtSeconds: number): number {
    if (!this.#playing) return this.#t;
    return this.#step(dtSeconds * this.#speed);
  }

  /** Advance from a rAF timestamp in ms. First call after play() is a no-op
   *  step (establishes the baseline). */
  tick(nowMs: number): number {
    if (!this.#playing) {
      this.#lastMs = nowMs;
      return this.#t;
    }
    if (this.#lastMs === null) {
      this.#lastMs = nowMs;
      return this.#t;
    }
    const dt = Math.max(0, (nowMs - this.#lastMs) / 1000);
    this.#lastMs = nowMs;
    // Clamp huge gaps (tab switch) so playback doesn't teleport.
    return this.#step(Math.min(dt, 0.25) * this.#speed);
  }

  #step(dt: number): number {
    this.#t += dt;
    if (this.#t >= this.#duration) {
      if (this.#loop) this.#t %= this.#duration;
      else {
        this.#t = this.#duration;
        this.#playing = false;
      }
    }
    return this.#t;
  }
}
