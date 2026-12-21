import { ORBIT_LIMITS, orbitBy, panOrbit, zoomOrbit, type OrbitState } from "./three-orbit.js";

/**
 * Pointer gestures for the orbit camera: one-pointer drag orbits,
 * shift/right/middle drag pans, two-pointer pinch zooms and pans by
 * midpoint, wheel zooms. Hand-rolled (no examples/jsm dependency) and
 * touch-first: the canvas gets touch-action:none in ThreeRenderer.mount
 * so pinch does not scroll the page on a phone.
 */

interface PointerSample {
  readonly x: number;
  readonly y: number;
}

export function attachOrbitGestures(
  canvas: HTMLCanvasElement,
  orbit: OrbitState,
  viewportHeight: () => number,
): () => void {
  const pointers = new Map<number, PointerSample>();
  let panMode = false;

  const midpoint = (): PointerSample => {
    const samples = [...pointers.values()];
    const a = samples[0] ?? { x: 0, y: 0 };
    const b = samples[1] ?? a;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const spread = (): number => {
    const samples = [...pointers.values()];
    const a = samples[0];
    const b = samples[1];
    if (a === undefined || b === undefined) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const down = (event: PointerEvent): void => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    panMode = event.shiftKey || event.button === 1 || event.button === 2;
    if (typeof canvas.setPointerCapture === "function") {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Capture is an enhancement; dragging still works without it.
      }
    }
  };

  const move = (event: PointerEvent): void => {
    const previous = pointers.get(event.pointerId);
    if (previous === undefined) return;
    const beforeMid = midpoint();
    const beforeSpread = spread();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      const afterSpread = spread();
      if (beforeSpread > 0 && afterSpread > 0) zoomOrbit(orbit, beforeSpread / afterSpread);
      const afterMid = midpoint();
      panOrbit(orbit, afterMid.x - beforeMid.x, afterMid.y - beforeMid.y, viewportHeight());
      return;
    }
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    if (panMode) panOrbit(orbit, dx, dy, viewportHeight());
    else orbitBy(orbit, dx, dy);
  };

  const up = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) panMode = false;
  };

  const wheel = (event: WheelEvent): void => {
    event.preventDefault();
    zoomOrbit(orbit, 1 + Math.sign(event.deltaY) * ORBIT_LIMITS.wheelZoomStep);
  };
  const contextMenu = (event: Event): void => event.preventDefault();

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("contextmenu", contextMenu);
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("wheel", wheel);
    canvas.removeEventListener("contextmenu", contextMenu);
  };
}
