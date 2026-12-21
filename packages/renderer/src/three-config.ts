/** Tunables for the Three adapter (config, not magic numbers). */

export const GEOMETRY_CONFIG = {
  /** curve3d tube radius, world units. */
  tubeRadius: 0.035,
  tubeRadialSegments: 8,
  /** points3d default size, world units (attenuated). */
  pointSize: 0.09,
} as const;

export const NODE_CONFIG = {
  hemisphereIntensity: 0.95,
  directionalIntensity: 1.7,
  directionalPosition: [5, 10, 7] as const,
  surfaceRoughness: 0.85,
  wireframeOpacity: 0.22,
  arrowHeadLengthMax: 0.35,
  arrowHeadLengthRatio: 0.18,
  arrowHeadWidth: 0.18,
  /** Legacy cube basis colors î/ĵ/k̂ (matrix-transform-3d convention). */
  basisColors: ["#ff6b6b", "#7ee787", "#58c4dd"] as const,
  gridColors: ["#3a4152", "#232833"] as const,
} as const;
