import * as THREE from "three";
import {
  PALETTES,
  resolveColor,
  type Axes3dNode,
  type PaletteName,
  type Vec3,
} from "@manimize/ir/frame";
import { makeLabelSprite } from "./three-labels.js";
import { mathToThree } from "./three-orbit.js";

/**
 * axes3d builder: three axis lines through the origin when in range
 * (else the min corner), an optional floor grid clipped to the x/y
 * ranges at z = zRange[0], and end labels. Axis colors are the palette
 * primary/secondary/accent tokens unless the node sets a color.
 */

export const AXES_CONFIG = {
  gridDivisions: 8,
  gridOpacity: 0.28,
  labelOffset: 0.35,
} as const;

const clampToRange = (value: number, range: readonly [number, number]): number =>
  Math.min(range[1], Math.max(range[0], value));

function lineObject(
  points: readonly Vec3[],
  colorHex: string,
  opacity: number,
): THREE.LineSegments {
  const positions = points.flatMap((p) => mathToThree(p));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: colorHex, transparent: opacity < 1, opacity }),
  );
}

export function buildAxes3d(node: Axes3dNode, palette: PaletteName): THREE.Group {
  const group = new THREE.Group();
  const tokens = PALETTES[palette].tokens;
  const opacity = node.style?.opacity ?? 1;
  const axisColor = (token: string): string =>
    node.color !== undefined ? resolveColor(node.color, palette) : token;
  const ox = clampToRange(0, node.xRange);
  const oy = clampToRange(0, node.yRange);
  const oz = clampToRange(0, node.zRange);
  const [x0, x1] = node.xRange;
  const [y0, y1] = node.yRange;
  const [z0, z1] = node.zRange;

  group.add(
    lineObject(
      [
        [x0, oy, oz],
        [x1, oy, oz],
      ],
      axisColor(tokens.primary),
      opacity,
    ),
  );
  group.add(
    lineObject(
      [
        [ox, y0, oz],
        [ox, y1, oz],
      ],
      axisColor(tokens.secondary),
      opacity,
    ),
  );
  group.add(
    lineObject(
      [
        [ox, oy, z0],
        [ox, oy, z1],
      ],
      axisColor(tokens.accent),
      opacity,
    ),
  );

  if (node.grid !== false) {
    const segments: Vec3[] = [];
    const divisions = AXES_CONFIG.gridDivisions;
    for (let i = 0; i <= divisions; i += 1) {
      const x = x0 + ((x1 - x0) * i) / divisions;
      const y = y0 + ((y1 - y0) * i) / divisions;
      segments.push([x, y0, z0], [x, y1, z0], [x0, y, z0], [x1, y, z0]);
    }
    group.add(lineObject(segments, tokens.muted, AXES_CONFIG.gridOpacity * opacity));
  }

  const offset = AXES_CONFIG.labelOffset;
  const labels: readonly (readonly [string | undefined, Vec3, string])[] = [
    [node.xLabel, [x1 + offset, oy, oz], axisColor(tokens.primary)],
    [node.yLabel, [ox, y1 + offset, oz], axisColor(tokens.secondary)],
    [node.zLabel, [ox, oy, z1 + offset], axisColor(tokens.accent)],
  ];
  for (const [text, at, color] of labels) {
    if (text === undefined || text.length === 0) continue;
    const sprite = makeLabelSprite(text, color, at);
    if (sprite !== null) group.add(sprite);
  }
  return group;
}
