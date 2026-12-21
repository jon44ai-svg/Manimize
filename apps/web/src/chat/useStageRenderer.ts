import { useCallback, useEffect, useRef, useState } from "react";
import { sceneToFrame, type Scene } from "@manimize/ir";
import {
  Canvas2dRenderer,
  PlaybackClock,
  sceneNeeds3d,
  type RendererPort,
} from "@manimize/renderer";
import { applyViewToFrame, type ViewTransform } from "./viewTransform";

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 540;
const TIME_UPDATE_INTERVAL_MS = 100;

export interface StageRenderer {
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>;
  /** WebGL underlay canvas for 3D scenes (composited under canvasRef). */
  readonly glCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  readonly needs3d: boolean;
  readonly playing: boolean;
  readonly time: number;
  readonly duration: number;
  togglePlay(): void;
  seek(time: number): void;
}

/**
 * Canvas2D stage for an authoring Scene, following stage.tsx's pattern:
 * every animation frame samples sceneToFrame(scene, params), applies the
 * pan/zoom view to its bounds, and hands the frame to the renderer port.
 * (When stream H adds timeline sampling to sceneToFrame, pass the clock
 * time as its third argument here.)
 */
export function useStageRenderer(
  scene: Scene,
  params: Readonly<Record<string, number>>,
  view: ViewTransform,
): StageRenderer {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<PlaybackClock | null>(null);
  const sceneRef = useRef(scene);
  const paramsRef = useRef(params);
  const viewRef = useRef(view);
  const [playing, setPlaying] = useState(true);
  const playingRef = useRef(playing);
  const [time, setTime] = useState(0);
  const duration = Math.max(0.1, scene.timeline.duration);

  useEffect(() => {
    sceneRef.current = scene;
    paramsRef.current = params;
    viewRef.current = view;
    playingRef.current = playing;
  });

  const [previousDuration, setPreviousDuration] = useState(duration);
  if (duration !== previousDuration) {
    setPreviousDuration(duration);
    setTime(0);
  }

  useEffect(() => {
    const clock = new PlaybackClock(duration, true);
    if (playingRef.current) clock.play();
    clockRef.current = clock;
  }, [duration]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    let cancelled = false;
    let raf = 0;
    let lastTimeUpdate = 0;
    const renderer: RendererPort = new Canvas2dRenderer({ drawTex: true });
    renderer.mount(canvas);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.resize(STAGE_WIDTH, STAGE_HEIGHT, dpr);
    // 3D underlay: lazy Three adapter on the stacked GL canvas; the 2D
    // pass then skips its background fill (transparent) so mixed scenes
    // composite (docs/3D-COLOR.md). Orbit gestures attach to the GL
    // canvas itself; SceneStage disables 2D pan/zoom while 3D is shown.
    let three: RendererPort | null = null;
    let threeLoading = false;
    const ensureThree = (): void => {
      const gl = glCanvasRef.current;
      if (three !== null || threeLoading || gl === null) return;
      threeLoading = true;
      void import("@manimize/renderer/three").then(({ ThreeRenderer }) => {
        threeLoading = false;
        if (cancelled) return;
        three = new ThreeRenderer();
        three.mount(gl);
        three.resize(STAGE_WIDTH, STAGE_HEIGHT, dpr);
      });
    };
    const frame = (now: number) => {
      if (cancelled) return;
      raf = requestAnimationFrame(frame);
      const clock = clockRef.current;
      if (clock === null) return;
      const t = clock.tick(now);
      const sampled = sceneToFrame(sceneRef.current, paramsRef.current, t);
      const needs3d = sceneNeeds3d(sampled);
      if (needs3d) {
        ensureThree();
        if (three !== null) {
          three.setScene(sampled);
          three.render(t, paramsRef.current);
        }
      }
      const framed = applyViewToFrame(sampled, viewRef.current);
      renderer.setScene(needs3d ? { ...framed, background: "transparent" } : framed);
      renderer.render(t, paramsRef.current);
      if (now - lastTimeUpdate > TIME_UPDATE_INTERVAL_MS) {
        lastTimeUpdate = now;
        setTime(t);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      renderer.dispose();
      three?.dispose();
    };
  }, []);

  const togglePlay = useCallback(() => {
    const clock = clockRef.current;
    if (clock === null) return;
    setPlaying(clock.toggle());
  }, []);

  const seek = useCallback((next: number) => {
    clockRef.current?.seek(next);
    setTime(next);
  }, []);

  const needs3d = sceneNeeds3d(sceneToFrame(scene, params, 0));
  return { canvasRef, glCanvasRef, needs3d, playing, time, duration, togglePlay, seek };
}
