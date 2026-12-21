import * as THREE from "three";
import type { Vec3 } from "@manimize/ir/frame";
import { mathToThree } from "./three-orbit.js";

/**
 * Projected text labels as canvas sprites (axis names, vector labels).
 * Sprites always face the camera, so labels stay readable while
 * orbiting; depthTest off keeps them from hiding inside a surface.
 * Headless (no DOM) returns null — geometry tests run without labels.
 */

export const LABEL_CONFIG = {
  canvasWidth: 256,
  canvasHeight: 64,
  font: "600 40px system-ui, sans-serif",
  /** Sprite size in world units [width, height]. */
  scale: [1.1, 0.275] as const,
} as const;

export function makeLabelSprite(text: string, colorHex: string, atMath: Vec3): THREE.Sprite | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = LABEL_CONFIG.canvasWidth;
  canvas.height = LABEL_CONFIG.canvasHeight;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return null;
  ctx.font = LABEL_CONFIG.font;
  ctx.fillStyle = colorHex;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(...mathToThree(atMath));
  sprite.scale.set(LABEL_CONFIG.scale[0], LABEL_CONFIG.scale[1], 1);
  sprite.renderOrder = 10;
  return sprite;
}
