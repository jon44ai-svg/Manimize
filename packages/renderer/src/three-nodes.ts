import * as THREE from "three";
import { PALETTES, type PaletteName, type SceneNode } from "@manimize/ir/frame";
import { GEOMETRY_CONFIG, NODE_CONFIG } from "./three-config.js";
import { buildCube, buildGrid3d } from "./three-legacy.js";
import { buildAxes3d } from "./three-axes.js";
import { lineGeometry, pointsGeometry, surfaceGeometry } from "./three-geometry.js";
import { tubeGeometry } from "./three-tube.js";
import {
  buildSolid3d,
  buildVector3d,
  nodeColor,
  nodeOpacity,
  standardMaterial,
} from "./three-solid.js";

/**
 * Frame node → THREE.Object3D builders for every 3D kind, legacy
 * grid3d/cube3d included (generalized from the matrix-transform-3d
 * path, not duplicated). 2D kinds return null: they belong to the
 * Canvas2D overlay pass. Caller owns disposal of geometries/materials.
 */

export function buildLights(palette: PaletteName): THREE.Group {
  const group = new THREE.Group();
  const tokens = PALETTES[palette];
  group.add(
    new THREE.HemisphereLight(
      tokens.foreground,
      tokens.background,
      NODE_CONFIG.hemisphereIntensity,
    ),
  );
  const directional = new THREE.DirectionalLight("#ffffff", NODE_CONFIG.directionalIntensity);
  directional.position.set(...NODE_CONFIG.directionalPosition);
  group.add(directional);
  return group;
}

export function buildNodeObject(node: SceneNode, palette: PaletteName): THREE.Object3D | null {
  switch (node.kind) {
    case "grid3d":
      return buildGrid3d(node);
    case "cube3d":
      return buildCube(node);
    case "axes3d":
      return buildAxes3d(node, palette);
    case "surface3d": {
      const group = new THREE.Group();
      const geometry = surfaceGeometry(node, palette);
      const opacity = nodeOpacity(node);
      group.add(
        new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            side: THREE.DoubleSide,
            roughness: NODE_CONFIG.surfaceRoughness,
            metalness: 0,
            transparent: opacity < 1,
            opacity,
          }),
        ),
      );
      if (node.wireframe === true) {
        group.add(
          new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({
              wireframe: true,
              color: PALETTES[palette].foreground,
              transparent: true,
              opacity: NODE_CONFIG.wireframeOpacity,
            }),
          ),
        );
      }
      return group;
    }
    case "points3d":
      return new THREE.Points(
        pointsGeometry(node, palette),
        new THREE.PointsMaterial({
          size: node.radius ?? GEOMETRY_CONFIG.pointSize,
          sizeAttenuation: true,
          vertexColors: true,
          transparent: nodeOpacity(node) < 1,
          opacity: nodeOpacity(node),
        }),
      );
    case "line3d":
      return new THREE.Line(
        lineGeometry(node.points),
        new THREE.LineBasicMaterial({
          color: nodeColor(node, palette),
          transparent: nodeOpacity(node) < 1,
          opacity: nodeOpacity(node),
        }),
      );
    case "vector3d":
      return buildVector3d(node, palette);
    case "curve3d":
      return new THREE.Mesh(tubeGeometry(node.points), standardMaterial(node, palette));
    case "solid3d":
      return buildSolid3d(node, palette);
    default:
      return null;
  }
}
