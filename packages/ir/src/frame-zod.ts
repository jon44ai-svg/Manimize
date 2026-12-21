import { z } from "zod";
import { PALETTE_NAMES } from "./color.js";

/** Shared Zod primitives for frame node schemas (2D and 3D). */

export const frameVec2 = z.tuple([z.number().finite(), z.number().finite()]);
export const frameVec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
export const frameRange = z.tuple([z.number().finite(), z.number().finite()]);
export const frameMat3 = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
]);
export const frameBounds = z
  .object({
    xMin: z.number().finite(),
    xMax: z.number().finite(),
    yMin: z.number().finite(),
    yMax: z.number().finite(),
  })
  .refine((b) => b.xMax > b.xMin && b.yMax > b.yMin, "bounds must be non-empty");
export const frameStyle = z
  .object({
    stroke: z.string().optional(),
    fill: z.string().optional(),
    width: z.number().positive().optional(),
    opacity: z.number().min(0).max(1).optional(),
    dash: z.array(z.number().nonnegative()).optional(),
    fontSize: z.number().positive().optional(),
  })
  .optional();
export const frameNodeBase = {
  id: z.string().min(1),
  layer: z.enum(["static", "dynamic"]).optional(),
  style: frameStyle,
  visible: z.boolean().optional(),
  color: z.string().max(64).optional(),
};
export const frameAlign = z.enum(["left", "center", "right"]).optional();
export const framePalette = z.enum(PALETTE_NAMES);
export const frameCamera3d = z.object({
  azimuthDeg: z.number().finite(),
  elevationDeg: z.number().min(-90).max(90).finite(),
  distance: z.number().positive().finite(),
  target: frameVec3.optional(),
});
