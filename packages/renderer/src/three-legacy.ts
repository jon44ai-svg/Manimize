import * as THREE from "three";
import type { SceneNode, Vec3 } from "@manimize/ir/frame";
import { applyMat3, interpolateFromIdentity } from "./math.js";
import { NODE_CONFIG } from "./three-config.js";

/**
 * Legacy grid3d/cube3d builders (Three-native y-up), generalized from
 * the original matrix-transform-3d path. Wave-4 kinds are math z-up
 * and live in three-nodes.ts / three-axes.ts.
 */

export function buildGrid3d(node: Extract<SceneNode, { kind: "grid3d" }>): THREE.Group {
  const group = new THREE.Group();
  group.add(
    new THREE.GridHelper(
      node.size ?? 8,
      node.divisions ?? 8,
      NODE_CONFIG.gridColors[0],
      NODE_CONFIG.gridColors[1],
    ),
  );
  group.add(new THREE.AxesHelper(2.5));
  return group;
}

const CUBE_VERTICES: readonly Vec3[] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];
const CUBE_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

export function buildCube(node: Extract<SceneNode, { kind: "cube3d" }>): THREE.Group {
  const group = new THREE.Group();
  const matrix = interpolateFromIdentity(node.matrix, node.progress ?? 1);
  const verts = CUBE_VERTICES.map((v) => applyMat3(matrix, v));
  const positions: number[] = [];
  for (const [a, b] of CUBE_EDGES) {
    const va = verts[a];
    const vb = verts[b];
    if (va !== undefined && vb !== undefined) positions.push(...va, ...vb);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  group.add(
    new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({
        color: node.style?.stroke ?? "#e8eaf0",
        transparent: true,
        opacity: node.style?.opacity ?? 1,
      }),
    ),
  );
  // Transformed basis vectors î, ĵ, k̂ as columns (Three-native coords).
  for (let i = 0; i < 3; i += 1) {
    const column: Vec3 = [matrix[i] ?? 0, matrix[3 + i] ?? 0, matrix[6 + i] ?? 0];
    const length = Math.hypot(...column);
    if (length < 1e-9) continue;
    group.add(
      new THREE.ArrowHelper(
        new THREE.Vector3(...column).normalize(),
        new THREE.Vector3(0, 0, 0),
        length,
        new THREE.Color(NODE_CONFIG.basisColors[i] ?? "#ffffff").getHex(),
        Math.min(NODE_CONFIG.arrowHeadLengthMax, length * NODE_CONFIG.arrowHeadLengthRatio),
        NODE_CONFIG.arrowHeadWidth,
      ),
    );
  }
  return group;
}
