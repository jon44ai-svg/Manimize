import { useEffect, useMemo, useRef, useState } from "react";
import {
  Canvas2dRenderer,
  FpsMeter,
  PlaybackClock,
  sceneNeeds3d,
  texToHtml,
  type RendererPort,
} from "@manimize/renderer";
import type { ParamValues } from "@manimize/ir/frame";
import type { Template } from "@manimize/templates";

const STAGE_WIDTH = 960;
const STAGE_HEIGHT = 540;

/**
 * Render stage: one canvas + playback controls + KaTeX overlay.
 *
 * Adapter selection is by scene content (`sceneNeeds3d`): Canvas2D for 2D
 * templates, Three.js (lazy chunk, WebGL2 baseline) for 3D ones. Every
 * animation frame rebuilds the sampled frame IR via the template's pure
 * (params, t) -> SceneIR and hands it to the renderer port; the Canvas2D
 * static-layer cache makes that cheap when only dynamic nodes move.
 */
export function Stage({
  template,
  params,
  controls,
}: {
  template: Template;
  params: ParamValues;
  controls: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<PlaybackClock | null>(null);
  const paramsRef = useRef<ParamValues>(params);
  useEffect(() => {
    paramsRef.current = params;
  }, [params]);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [fps, setFps] = useState(0);
  const [backend, setBackend] = useState("…");

  const texHtml = useMemo(
    () => template.texLabels(params).map((tex) => texToHtml(tex)),
    [template, params],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    let cancelled = false;
    let raf = 0;
    let renderer: RendererPort | null = null;
    const clock = new PlaybackClock(template.duration, template.loop);
    clockRef.current = clock;
    clock.play();
    setPlaying(true);
    const meter = new FpsMeter();
    let lastFpsUpdate = 0;

    const frame = (now: number) => {
      if (cancelled) return;
      raf = requestAnimationFrame(frame);
      if (renderer === null) return;
      const t = clock.tick(now);
      renderer.setScene(template.createScene(paramsRef.current, t));
      renderer.render(t, paramsRef.current);
      meter.frame(now);
      if (now - lastFpsUpdate > 500) {
        lastFpsUpdate = now;
        setFps(Math.round(meter.fps));
        setTime(t);
        setBackend(renderer.stats().backend);
      }
    };

    const start = (created: RendererPort) => {
      if (cancelled) {
        created.dispose();
        return;
      }
      renderer = created;
      renderer.mount(canvas);
      renderer.resize(STAGE_WIDTH, STAGE_HEIGHT, Math.min(window.devicePixelRatio || 1, 2));
      setBackend(created.kind);
      raf = requestAnimationFrame(frame);
    };

    if (sceneNeeds3d(template.createScene(paramsRef.current, 0))) {
      void import("@manimize/renderer/three").then(({ ThreeRenderer }) => {
        start(new ThreeRenderer());
      });
    } else {
      start(new Canvas2dRenderer({ drawTex: false })); // KaTeX overlay typesets labels
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      renderer?.dispose();
      clockRef.current = null;
    };
    // One stage instance per template (parent keys by template id).
  }, [template]);

  const togglePlay = () => {
    const clock = clockRef.current;
    if (clock === null) return;
    setPlaying(clock.toggle());
  };

  return (
    <div className="stage">
      <div className="stage-frame" data-testid="stage-frame">
        <canvas
          ref={canvasRef}
          data-testid="stage-canvas"
          width={STAGE_WIDTH}
          height={STAGE_HEIGHT}
          className="stage-canvas"
        />
        <div className="tex-overlay" data-testid="tex-labels" aria-hidden="true">
          {texHtml.map((html, i) => (
            // KaTeX output from our own template label strings (throwOnError
            // is off in texToHtml); never raw user/LLM HTML.
            <div key={i} dangerouslySetInnerHTML={{ __html: html }} />
          ))}
        </div>
      </div>
      <div className="stage-bar" data-testid="stage-bar">
        {controls && (
          <>
            <button type="button" data-testid="play-pause" onClick={togglePlay}>
              {playing ? "Pause" : "Play"}
            </button>
            <input
              type="range"
              data-testid="seek"
              aria-label="Seek"
              min={0}
              max={template.duration}
              step={0.01}
              value={time}
              onChange={(event) => {
                const next = Number(event.target.value);
                clockRef.current?.seek(next);
                setTime(next);
              }}
            />
            <span className="stage-time" data-testid="stage-time">
              {time.toFixed(2)}s / {template.duration.toFixed(0)}s
            </span>
          </>
        )}
        <span className="stage-meta">
          <span data-testid="render-backend" data-backend={backend}>
            {backend}
          </span>{" "}
          · <span data-testid="fps">{fps} fps</span>
        </span>
      </div>
    </div>
  );
}
