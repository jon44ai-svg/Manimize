import type { Mat3, Vec3 } from "@manimize/ir/frame";

/** Pure, dependency-free math shared by renderers and templates. */

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const clamp01 = (v: number): number => clamp(v, 0, 1);

/** Smoothstep easing, the Manim-ish default for reveals. */
export const easeInOut = (t: number): number => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

export const IDENTITY3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function applyMat3(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

/** a ∘ b (apply b first, then a). */
export function multiplyMat3(a: Mat3, b: Mat3): Mat3 {
  const out = new Array<number>(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] =
        (a[r * 3] ?? 0) * (b[c] ?? 0) +
        (a[r * 3 + 1] ?? 0) * (b[3 + c] ?? 0) +
        (a[r * 3 + 2] ?? 0) * (b[6 + c] ?? 0);
    }
  }
  return out as unknown as Mat3;
}

export const rotationX = (rad: number): Mat3 => {
  const c = Math.cos(rad),
    s = Math.sin(rad);
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
export const rotationY = (rad: number): Mat3 => {
  const c = Math.cos(rad),
    s = Math.sin(rad);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
export const rotationZ = (rad: number): Mat3 => {
  const c = Math.cos(rad),
    s = Math.sin(rad);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
export const scale3 = (x: number, y: number, z: number): Mat3 => [x, 0, 0, 0, y, 0, 0, 0, z];

export const determinant3 = (m: Mat3): number =>
  m[0] * (m[4] * m[8] - m[5] * m[7]) -
  m[1] * (m[3] * m[8] - m[5] * m[6]) +
  m[2] * (m[3] * m[7] - m[4] * m[6]);

/** Element-wise interpolation identity → m by t (used to animate a
 *  matrix transform; note: not a rotation-preserving path, by design —
 *  it shows the linear map itself, like 3b1b's grid morph). */
export function interpolateFromIdentity(m: Mat3, t: number): Mat3 {
  const k = clamp01(t);
  if (k === 0) return IDENTITY3;
  if (k === 1) return m;
  return m.map((v, i) => lerp(i % 4 === 0 ? 1 : 0, v, k)) as unknown as Mat3;
}

/** Deterministic seeded RNG (mulberry32) — same seed, same scene. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sample f over [xMin, xMax] into n+1 points, dropping non-finite y
 *  (asymptotes become gaps the polyline simply bridges — v1 tradeoff). */
export function sampleFunction(
  f: (x: number) => number,
  xMin: number,
  xMax: number,
  n = 200,
): readonly (readonly [number, number])[] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = xMin + ((xMax - xMin) * i) / n;
    const y = f(x);
    if (Number.isFinite(y)) pts.push([x, y]);
  }
  return pts;
}
