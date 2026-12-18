import { useCallback, useEffect, useRef, type PointerEvent, type WheelEvent } from "react";
import type { Bounds } from "@manimize/ir/frame";
import { panViewByPixels, zoomView, type ViewTransform } from "./viewTransform";

interface TrackedPointer {
  readonly x: number;
  readonly y: number;
}

/**
 * Touch/mouse view gestures for the stage: one pointer drags to pan
 * ("orbit" for 2D scenes), two pointers pinch to zoom and pan by their
 * midpoint, wheel zooms on desktop. Buttons in SceneStage expose the
 * same transform without gestures.
 */
export function useViewGestures(
  view: ViewTransform,
  setView: (view: ViewTransform) => void,
  getBounds: () => Bounds,
) {
  const pointersRef = useRef(new Map<number, TrackedPointer>());
  const pinchDistanceRef = useRef<number | null>(null);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  });

  const onPointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    pinchDistanceRef.current = null;
  }, []);

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const pointers = pointersRef.current;
      const previous = pointers.get(event.pointerId);
      if (previous === undefined) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const rect = event.currentTarget.getBoundingClientRect();
      if (pointers.size === 1) {
        setView(
          panViewByPixels(
            viewRef.current,
            getBounds(),
            event.clientX - previous.x,
            event.clientY - previous.y,
            rect.width,
            rect.height,
          ),
        );
        return;
      }
      if (pointers.size === 2) {
        const [first, second] = [...pointers.values()];
        if (first === undefined || second === undefined) return;
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        const lastDistance = pinchDistanceRef.current;
        pinchDistanceRef.current = distance;
        if (lastDistance !== null && lastDistance > 0) {
          setView(zoomView(viewRef.current, distance / lastDistance));
        }
      }
    },
    [getBounds, setView],
  );

  const endPointer = useCallback((event: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    pinchDistanceRef.current = null;
  }, []);

  const onWheel = useCallback(
    (event: WheelEvent<HTMLDivElement>) => {
      setView(zoomView(viewRef.current, event.deltaY < 0 ? 1.1 : 1 / 1.1));
    },
    [setView],
  );

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: endPointer,
    onPointerCancel: endPointer,
    onWheel,
  };
}
