/**
 * Resource caps for sampled geometry (config, not magic numbers scattered
 * through schema/semantic/adapter). Sized for a Mali-G68-class phone GPU
 * and for the adapter re-sampling a scene every animation frame: the
 * defaults stay well under the caps, caps only stop pathological input.
 */
export const IR_LIMITS = {
  /** Surface grid default per axis when resolution is absent (64×64). */
  surfaceResolutionDefault: 64,
  /** Surface grid hard cap per axis. */
  surfaceResolutionMax: 128,
  /** Surface vertex budget across both axes (128×128 grid = 16641). */
  surfaceVerticesMax: 16_641,
  /** points3d item cap (one THREE.Points draw). */
  points3dMax: 10_000,
  /** line3d vertex cap. */
  line3dPointsMax: 10_000,
  /** curve3d sample default when samples is absent. */
  curveSamplesDefault: 256,
  /** curve3d sample hard cap (tube geometry is built per sample). */
  curveSamplesMax: 2_048,
  /** Solid tessellation segments (sphere/cone/cylinder) in the renderer. */
  solidSegments: 32,
} as const;

/** Normalize surface3d `samples` (per-axis count or [nx, ny]) to a grid. */
export function surfaceGridSize(
  samples: number | readonly [number, number] | undefined,
): readonly [number, number] {
  if (samples === undefined) {
    return [IR_LIMITS.surfaceResolutionDefault, IR_LIMITS.surfaceResolutionDefault];
  }
  return typeof samples === "number" ? [samples, samples] : samples;
}
