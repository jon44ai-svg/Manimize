import type { Bounds, SceneIR } from "@manimize/ir/frame";

/**
 * Stage view transform: pan offset (world units) + zoom scale applied to
 * frame bounds. One-finger drag pans ("orbit" for 2D scenes), pinch zooms;
 * the same transform is reachable from buttons/wheel for non-touch use.
 */

export interface ViewTransform {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly scale: number;
}

export const IDENTITY_VIEW: ViewTransform = { offsetX: 0, offsetY: 0, scale: 1 };
export const MIN_VIEW_SCALE = 0.25;
export const MAX_VIEW_SCALE = 8;
export const VIEW_ZOOM_STEP = 1.25;

export function clampViewScale(scale: number): number {
  return Math.min(MAX_VIEW_SCALE, Math.max(MIN_VIEW_SCALE, scale));
}

export function zoomView(view: ViewTransform, factor: number): ViewTransform {
  return { ...view, scale: clampViewScale(view.scale * factor) };
}

/** Dragging by screen pixels moves the world opposite the drag. */
export function panViewByPixels(
  view: ViewTransform,
  bounds: Bounds,
  deltaXPixels: number,
  deltaYPixels: number,
  viewportWidthPixels: number,
  viewportHeightPixels: number,
): ViewTransform {
  const worldPerPixelX = (bounds.xMax - bounds.xMin) / Math.max(1, viewportWidthPixels);
  const worldPerPixelY = (bounds.yMax - bounds.yMin) / Math.max(1, viewportHeightPixels);
  return {
    ...view,
    offsetX: view.offsetX - deltaXPixels * worldPerPixelX,
    // Screen y grows downward, world y upward.
    offsetY: view.offsetY + deltaYPixels * worldPerPixelY,
  };
}

export function viewedBounds(bounds: Bounds, view: ViewTransform): Bounds {
  const centerX = (bounds.xMin + bounds.xMax) / 2 + view.offsetX;
  const centerY = (bounds.yMin + bounds.yMax) / 2 + view.offsetY;
  const halfWidth = (bounds.xMax - bounds.xMin) / 2 / view.scale;
  const halfHeight = (bounds.yMax - bounds.yMin) / 2 / view.scale;
  return {
    xMin: centerX - halfWidth,
    xMax: centerX + halfWidth,
    yMin: centerY - halfHeight,
    yMax: centerY + halfHeight,
  };
}

/** Apply the view to frame bounds and any axes-node bounds so they agree. */
export function applyViewToFrame(frame: SceneIR, view: ViewTransform): SceneIR {
  if (view.offsetX === 0 && view.offsetY === 0 && view.scale === 1) return frame;
  return {
    ...frame,
    bounds: viewedBounds(frame.bounds, view),
    nodes: frame.nodes.map((node) =>
      node.kind === "axes" ? { ...node, bounds: viewedBounds(node.bounds, view) } : node,
    ),
  };
}
