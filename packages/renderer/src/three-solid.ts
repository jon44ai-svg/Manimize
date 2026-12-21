import * as THREE from "three";
import {
  IR_LIMITS,
  resolveColor,
  type PaletteName,
  type SceneNode,
  type Solid3dNode,
  type Vec3,
} from "@manimize/ir/frame";
import { NODE_CONFIG } from "./three-config.js";
import { makeLabelSprite } from "./three-labels.js";
import { mathToThree } from "./three-orbit.js";

/** Solid/vector builders + shared node color/material helpers. */

export const nodeColor = (node: SceneNode, palette: PaletteName): string =>
  resolveColor(node.color ?? node.style?.stroke ?? "primary", palette);
export const nodeOpacity = (node: SceneNode): number => node.style?.opacity ?? 1;

export function standardMaterial(
  node: SceneNode,
  palette: PaletteName,
): THREE.MeshStandardMaterial {
  const opacity = nodeOpacity(node);
  return new THREE.MeshStandardMaterial({
    color: nodeColor(node, palette),
    roughness: NODE_CONFIG.surfaceRoughness,
    metalness: 0,
    transparent: opacity < 1,
    opacity,
  });
}

function arrowHelper(from: Vec3, to: Vec3, colorHex: string): THREE.ArrowHelper | null {
  const fromThree = new THREE.Vector3(...mathToThree(from));
  const toThree = new THREE.Vector3(...mathToThree(to));
  const direction = toThree.clone().sub(fromThree);
  const length = direction.length();
  if (length < 1e-9) return null;
  return new THREE.ArrowHelper(
    direction.normalize(),
    fromThree,
    length,
    new THREE.Color(colorHex).getHex(),
    Math.min(NODE_CONFIG.arrowHeadLengthMax, length * NODE_CONFIG.arrowHeadLengthRatio),
    NODE_CONFIG.arrowHeadWidth,
  );
}

function solidGeometry(node: Solid3dNode): THREE.BufferGeometry {
  const segments = IR_LIMITS.solidSegments;
  const radius = node.radius ?? 1;
  const height = node.height ?? 2;
  switch (node.shape) {
    case "sphere":
      return new THREE.SphereGeometry(radius, segments, Math.max(8, segments / 2));
    case "box": {
      const [dx, dy, dz] = node.dimensions ?? [1, 1, 1];
      // Three Y is math z, Three Z is math y.
      return new THREE.BoxGeometry(dx, dz, dy);
    }
    case "cone":
      return new THREE.ConeGeometry(radius, height, segments);
    case "cylinder":
      return new THREE.CylinderGeometry(radius, radius, height, segments);
  }
}

export function buildVector3d(
  node: Extract<SceneNode, { kind: "vector3d" }>,
  palette: PaletteName,
): THREE.Group {
  const group = new THREE.Group();
  const helper = arrowHelper(node.from, node.to, nodeColor(node, palette));
  if (helper !== null) group.add(helper);
  if (node.label !== undefined && node.label.length > 0) {
    const sprite = makeLabelSprite(node.label, nodeColor(node, palette), node.to);
    if (sprite !== null) group.add(sprite);
  }
  return group;
}

export function buildSolid3d(node: Solid3dNode, palette: PaletteName): THREE.Mesh {
  const material = standardMaterial(node, palette);
  material.wireframe = node.wireframe === true;
  const mesh = new THREE.Mesh(solidGeometry(node), material);
  mesh.position.set(...mathToThree(node.center));
  return mesh;
}
