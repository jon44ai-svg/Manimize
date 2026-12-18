import { mulberry32 } from "@manimize/renderer";

/** Pure domain math for templates. Everything here is unit-tested and
 *  deterministic — no Date, no Math.random (seeded RNG only). */

export const derivative = (f: (x: number) => number, x: number, h = 1e-5): number =>
  (f(x + h) - f(x - h)) / (2 * h);

/** Trapezoidal integral. */
export function integral(f: (x: number) => number, a: number, b: number, n = 1000): number {
  if (a === b) return 0;
  const h = (b - a) / n;
  let sum = 0.5 * (f(a) + f(b));
  for (let i = 1; i < n; i++) sum += f(a + i * h);
  return sum * h;
}

/* ---------------- Pendulum (nonlinear, RK4) ---------------- */

export interface PendulumState {
  readonly theta: number;
  readonly omega: number;
}

/** θ'' = -(g/L)·sinθ - damping·ω. Integrated with RK4 at fixed dt so the
 *  same t always yields the same angle (reproducibility). */
export function pendulumAngleAt(
  t: number,
  length: number,
  gravity: number,
  theta0: number,
  damping = 0,
): PendulumState {
  const dt = 1 / 240;
  let theta = theta0;
  let omega = 0;
  const accel = (th: number, om: number): number =>
    -(gravity / length) * Math.sin(th) - damping * om;
  const steps = Math.max(0, Math.round(t / dt));
  for (let i = 0; i < steps; i++) {
    const k1t = omega,
      k1o = accel(theta, omega);
    const k2t = omega + (dt / 2) * k1o,
      k2o = accel(theta + (dt / 2) * k1t, omega + (dt / 2) * k1o);
    const k3t = omega + (dt / 2) * k2o,
      k3o = accel(theta + (dt / 2) * k2t, omega + (dt / 2) * k2o);
    const k4t = omega + dt * k3o,
      k4o = accel(theta + dt * k3t, omega + dt * k3o);
    theta += (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
    omega += (dt / 6) * (k1o + 2 * k2o + 2 * k3o + k4o);
  }
  return { theta, omega };
}

/** States at several ascending times from ONE integration pass
 *  (trails would otherwise re-integrate from 0 per sample, per frame). */
export function pendulumStatesAt(
  times: readonly number[],
  length: number,
  gravity: number,
  theta0: number,
  damping = 0,
): PendulumState[] {
  const sorted = [...times].sort((a, b) => a - b);
  const out = new Map<number, PendulumState>();
  const dt = 1 / 240;
  let theta = theta0,
    omega = 0,
    step = 0;
  const accel = (th: number, om: number): number =>
    -(gravity / length) * Math.sin(th) - damping * om;
  for (const t of sorted) {
    const target = Math.max(0, Math.round(t / dt));
    while (step < target) {
      const k1t = omega,
        k1o = accel(theta, omega);
      const k2t = omega + (dt / 2) * k1o,
        k2o = accel(theta + (dt / 2) * k1t, omega + (dt / 2) * k1o);
      const k3t = omega + (dt / 2) * k2o,
        k3o = accel(theta + (dt / 2) * k2t, omega + (dt / 2) * k2o);
      const k4t = omega + dt * k3o,
        k4o = accel(theta + dt * k3t, omega + dt * k3o);
      theta += (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
      omega += (dt / 6) * (k1o + 2 * k2o + 2 * k3o + k4o);
      step++;
    }
    out.set(t, { theta, omega });
  }
  return times.map((t) => out.get(t) ?? { theta: theta0, omega: 0 });
}

/** Small-angle period T = 2π√(L/g). */
export const pendulumPeriod = (length: number, gravity: number): number =>
  2 * Math.PI * Math.sqrt(length / gravity);

/* ---------------- Projectile ---------------- */

export interface ProjectileState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly landed: boolean;
}

export function projectileAt(
  t: number,
  v0: number,
  angleRad: number,
  gravity: number,
): ProjectileState {
  const vx = v0 * Math.cos(angleRad);
  const vy0 = v0 * Math.sin(angleRad);
  const flight = (2 * vy0) / gravity;
  const tt = Math.min(Math.max(t, 0), flight);
  return {
    x: vx * tt,
    y: Math.max(0, vy0 * tt - 0.5 * gravity * tt * tt),
    vx,
    vy: vy0 - gravity * tt,
    landed: t >= flight,
  };
}

export const projectileRange = (v0: number, angleRad: number, g: number): number =>
  (v0 * v0 * Math.sin(2 * angleRad)) / g;

export const projectileFlightTime = (v0: number, angleRad: number, g: number): number =>
  (2 * v0 * Math.sin(angleRad)) / g;

/* ---------------- Waves ---------------- */

/** Sum of two point-source waves at (x,y), sources at (±sep/2, 0). */
export function waveInterferenceAt(
  x: number,
  y: number,
  t: number,
  separation: number,
  wavelength: number,
  amplitude: number,
  speed = 1,
): number {
  const k = (2 * Math.PI) / wavelength;
  const omega = k * speed;
  const r1 = Math.hypot(x + separation / 2, y);
  const r2 = Math.hypot(x - separation / 2, y);
  // 1/√r falloff, softened near sources.
  const a1 = amplitude / Math.sqrt(r1 + 0.5);
  const a2 = amplitude / Math.sqrt(r2 + 0.5);
  return a1 * Math.sin(k * r1 - omega * t) + a2 * Math.sin(k * r2 - omega * t);
}

/* ---------------- Vector field ---------------- */

/** Rotational + radial field: F = strength·(-y, x)/r²-ish blended with a
 *  sink/source term `radial` (-1 sink … +1 source). */
export function vectorFieldAt(
  x: number,
  y: number,
  strength: number,
  radial: number,
): readonly [number, number] {
  const r2 = x * x + y * y + 0.35;
  const swirl = strength / r2;
  const rad = (radial * strength) / r2;
  return [-y * swirl + x * rad, x * swirl + y * rad];
}

/* ---------------- Sorting / searching ---------------- */

export function seededValues(n: number, seed: number, max = 10): number[] {
  const rand = mulberry32(seed);
  return Array.from({ length: n }, () => 1 + Math.floor(rand() * max));
}

export interface SortStep {
  readonly values: readonly number[];
  readonly compared: readonly [number, number] | null;
  readonly swapped: boolean;
}

/** Full bubble-sort trace: initial state + one snapshot per comparison.
 *  Templates index into this by t — scrubbing is free and exact. */
export function bubbleSortTrace(input: readonly number[]): SortStep[] {
  const a = [...input];
  const steps: SortStep[] = [{ values: [...a], compared: null, swapped: false }];
  for (let end = a.length - 1; end > 0; end--) {
    let anySwap = false;
    for (let i = 0; i < end; i++) {
      const x = a[i] ?? 0,
        y = a[i + 1] ?? 0;
      const swapped = x > y;
      if (swapped) {
        a[i] = y;
        a[i + 1] = x;
        anySwap = true;
      }
      steps.push({ values: [...a], compared: [i, i + 1], swapped });
    }
    if (!anySwap) break;
  }
  steps.push({ values: [...a], compared: null, swapped: false });
  return steps;
}

export interface SearchStep {
  readonly lo: number;
  readonly hi: number;
  readonly mid: number;
  readonly found: boolean;
}

/** Binary-search trace over a sorted array. */
export function binarySearchTrace(sorted: readonly number[], target: number): SearchStep[] {
  const steps: SearchStep[] = [];
  let lo = 0,
    hi = sorted.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const v = sorted[mid] ?? NaN;
    steps.push({ lo, hi, mid, found: v === target });
    if (v === target) break;
    if (v < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return steps;
}
