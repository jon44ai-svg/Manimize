import * as THREE from "three";
import {
  colormapColor,
  resolveColor,
  type PaletteName,
  type Points3dNode,
  type Surface3dNode,
  type Vec3,
} from "@manimize/ir/frame";
import { mathToThree } from "./three-orbit.js";

/**
 * Pure BufferGeometry builders for frame 3D nodes (math z-up in, Three
 * y-up out). No DOM, no GL context: unit tests assert vertex/index
 * counts, hole skipping and vertex colors headlessly. Callers own
 * disposal (ThreeRenderer traverses and disposes on setScene/dispose).
 */

function colorChannels(hex: string): readonly [number, number, number] {
  const color = new THREE.Color(hex);
  return [color.r, color.g, color.b];
}

/** Normalized colormap position for a value; flat range maps to 0.5. */
export function valueToUnit(value: number, range: readonly [number, number]): number {
  const span = range[1] - range[0];
  if (!(span > 0)) return 0.5;
  return Math.min(1, Math.max(0, (value - range[0]) / span));
}

export function surfaceGeometry(node: Surface3dNode, palette: PaletteName): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const remap = new Map<number, number>();
  node.points.forEach((point, index) => {
    if (point === null) return;
    remap.set(index, positions.length / 3);
    positions.push(...mathToThree(point));
    const value = node.values[index];
    const hex =
      node.colormap !== undefined && value !== null && value !== undefined
        ? colormapColor(node.colormap, valueToUnit(value, node.valueRange))
        : resolveColor(node.color ?? "primary", palette);
    colors.push(...colorChannels(hex));
  });
  const indices: number[] = [];
  for (let row = 0; row < node.rows - 1; row += 1) {
    for (let col = 0; col < node.columns - 1; col += 1) {
      const a = remap.get(row * node.columns + col);
      const b = remap.get(row * node.columns + col + 1);
      const c = remap.get((row + 1) * node.columns + col);
      const d = remap.get((row + 1) * node.columns + col + 1);
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      indices.push(a, b, c, b, d, c); // winding: normals point +z (math up)
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function pointsGeometry(node: Points3dNode, palette: PaletteName): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  for (const item of node.items) {
    positions.push(...mathToThree(item.at));
    const hex =
      item.color !== undefined
        ? resolveColor(item.color, palette)
        : node.colormap !== undefined && item.value !== undefined && node.valueRange !== undefined
          ? colormapColor(node.colormap, valueToUnit(item.value, node.valueRange))
          : resolveColor(node.color ?? "primary", palette);
    colors.push(...colorChannels(hex));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

export function lineGeometry(points: readonly Vec3[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      points.flatMap((p) => mathToThree(p)),
      3,
    ),
  );
  return geometry;
}
