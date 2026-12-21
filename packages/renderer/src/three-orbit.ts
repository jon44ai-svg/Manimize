import type { Camera3d, Vec3 } from "@manimize/ir/frame";
import { clamp } from "./math.js";

/**
 * Spherical orbit camera + gesture math for the Three adapter.
 * OrbitState is Three-native (y-up, target in Three coords); Camera3d
 * is the IR's math convention (z-up). Conversions are pure and tested:
 * math (x, y, z) maps to Three (x, z, -y), a right-handed map.
 */

export interface OrbitState {
  theta: number; // azimuth, rad
  phi: number; // polar from +Y, rad, clamped away from poles
  radius: number;
  target: Vec3; // Three coords
}

export const ORBIT_LIMITS = {
  radiusMin: 2,
  radiusMax: 60,
  phiMin: 0.05,
  /** Radians of orbit per dragged pixel. */
  orbitRadPerPixel: 0.008,
  /** Wheel notch zoom factor step. */
  wheelZoomStep: 0.1,
  /** Pan world-units-per-pixel scale, relative to radius/viewport. */
  panFactor: 1.2,
} as const;

export const defaultOrbit = (): OrbitState => ({
  theta: 0.7,
  phi: 1.05,
  radius: 9,
  target: [0, 0, 0],
});

export function orbitCameraPosition(o: OrbitState): Vec3 {
  const phi = clamp(o.phi, ORBIT_LIMITS.phiMin, Math.PI - ORBIT_LIMITS.phiMin);
  return [
    o.target[0] + o.radius * Math.sin(phi) * Math.sin(o.theta),
    o.target[1] + o.radius * Math.cos(phi),
    o.target[2] + o.radius * Math.sin(phi) * Math.cos(o.theta),
  ];
}

/** Math z-up → Three y-up. */
export const mathToThree = (p: Vec3): Vec3 => [p[0], p[2], -p[1]];
/** Three y-up → math z-up. */
export const threeToMath = (p: Vec3): Vec3 => [p[0], -p[2], p[1]];

const DEG = Math.PI / 180;

export function orbitFromCamera3d(camera: Camera3d): OrbitState {
  const azimuth = camera.azimuthDeg * DEG;
  const elevation = clamp(camera.elevationDeg, -89, 89) * DEG;
  const targetMath = camera.target ?? [0, 0, 0];
  const offsetMath: Vec3 = [
    camera.distance * Math.cos(elevation) * Math.cos(azimuth),
    camera.distance * Math.cos(elevation) * Math.sin(azimuth),
    camera.distance * Math.sin(elevation),
  ];
  const offset = mathToThree(offsetMath);
  return {
    theta: Math.atan2(offset[0], offset[2]),
    phi: Math.acos(clamp(offset[1] / camera.distance, -1, 1)),
    radius: clamp(camera.distance, ORBIT_LIMITS.radiusMin, ORBIT_LIMITS.radiusMax),
    target: mathToThree(targetMath),
  };
}

/** Bake the current interactive orbit back into an IR camera3d. */
export function camera3dFromOrbit(orbit: OrbitState): Camera3d {
  const position = orbitCameraPosition(orbit);
  const offset: Vec3 = [
    position[0] - orbit.target[0],
    position[1] - orbit.target[1],
    position[2] - orbit.target[2],
  ];
  const offsetMath = threeToMath(offset);
  const distance = Math.hypot(...offsetMath);
  return {
    azimuthDeg: Math.atan2(offsetMath[1], offsetMath[0]) / DEG,
    elevationDeg: Math.asin(clamp(offsetMath[2] / distance, -1, 1)) / DEG,
    distance,
    target: threeToMath(orbit.target),
  };
}

export function orbitBy(orbit: OrbitState, dxPixels: number, dyPixels: number): void {
  orbit.theta -= dxPixels * ORBIT_LIMITS.orbitRadPerPixel;
  orbit.phi = clamp(
    orbit.phi - dyPixels * ORBIT_LIMITS.orbitRadPerPixel,
    ORBIT_LIMITS.phiMin,
    Math.PI - ORBIT_LIMITS.phiMin,
  );
}

export function zoomOrbit(orbit: OrbitState, factor: number): void {
  if (!Number.isFinite(factor) || factor <= 0) return;
  orbit.radius = clamp(orbit.radius * factor, ORBIT_LIMITS.radiusMin, ORBIT_LIMITS.radiusMax);
}

type MutableVec3 = [number, number, number];
const sub = (a: Vec3, b: Vec3): MutableVec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): MutableVec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (v: Vec3): MutableVec3 => {
  const length = Math.hypot(...v);
  return length < 1e-12 ? [0, 0, 0] : [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * Pan by dragging the world: target moves opposite the drag in the
 * camera plane, scaled so a full-viewport drag pans ~radius units.
 */
export function panOrbit(
  orbit: OrbitState,
  dxPixels: number,
  dyPixels: number,
  viewportHeightPixels: number,
): void {
  const forward = normalize(sub(orbit.target, orbitCameraPosition(orbit)));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const worldPerPixel = (orbit.radius * ORBIT_LIMITS.panFactor) / Math.max(1, viewportHeightPixels);
  const move: MutableVec3 = [
    (-right[0] * dxPixels + up[0] * dyPixels) * worldPerPixel,
    (-right[1] * dxPixels + up[1] * dyPixels) * worldPerPixel,
    (-right[2] * dxPixels + up[2] * dyPixels) * worldPerPixel,
  ];
  orbit.target = [orbit.target[0] + move[0], orbit.target[1] + move[1], orbit.target[2] + move[2]];
}
