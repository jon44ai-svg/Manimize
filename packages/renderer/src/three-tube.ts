import * as THREE from "three";
import type { Vec3 } from "@manimize/ir/frame";
import { GEOMETRY_CONFIG } from "./three-config.js";
import { mathToThree } from "./three-orbit.js";

type MutableVec3 = [number, number, number];
const sub = (a: Vec3, b: Vec3): MutableVec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): MutableVec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (v: Vec3): MutableVec3 => {
  const length = Math.hypot(...v);
  return length < 1e-12 ? [1, 0, 0] : [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * Tube around a polyline (parallel-transport-ish frames via a fixed
 * reference axis; degenerate tangents fall back to +x). WebGL lines are
 * 1px, so curve3d renders as a tube to stay visible on a phone.
 */
export function tubeGeometry(
  points: readonly Vec3[],
  radius: number = GEOMETRY_CONFIG.tubeRadius,
  radialSegments: number = GEOMETRY_CONFIG.tubeRadialSegments,
): THREE.BufferGeometry {
  const three = points.map(mathToThree);
  const positions: number[] = [];
  const indices: number[] = [];
  three.forEach((point, i) => {
    const prev = three[Math.max(0, i - 1)] ?? point;
    const next = three[Math.min(three.length - 1, i + 1)] ?? point;
    const tangent = normalize(sub(next, prev));
    const reference: Vec3 = Math.abs(tangent[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const normal = normalize(cross(reference, tangent));
    const binormal = cross(tangent, normal);
    for (let s = 0; s < radialSegments; s += 1) {
      const angle = (s / radialSegments) * Math.PI * 2;
      const cos = Math.cos(angle) * radius;
      const sin = Math.sin(angle) * radius;
      positions.push(
        point[0] + normal[0] * cos + binormal[0] * sin,
        point[1] + normal[1] * cos + binormal[1] * sin,
        point[2] + normal[2] * cos + binormal[2] * sin,
      );
    }
    if (i > 0) {
      const base = i * radialSegments;
      const prevBase = (i - 1) * radialSegments;
      for (let s = 0; s < radialSegments; s += 1) {
        const sNext = (s + 1) % radialSegments;
        indices.push(
          prevBase + s,
          base + s,
          prevBase + sNext,
          base + s,
          base + sNext,
          prevBase + sNext,
        );
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
