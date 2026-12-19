import { useCallback, useMemo, useState } from "react";
import { sceneToFrame, type Scene } from "@manimize/ir";
import { ExportShareControls } from "../export-ui/ExportShareControls";
import { useStageRenderer, STAGE_HEIGHT, STAGE_WIDTH } from "./useStageRenderer";
import { useViewGestures } from "./useViewGestures";
import { IDENTITY_VIEW, VIEW_ZOOM_STEP, zoomView, type ViewTransform } from "./viewTransform";

export interface SceneStageProps {
  readonly scene: Scene;
  readonly previewScene: Scene | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
}

function defaultParams(scene: Scene): Record<string, number> {
  const params: Record<string, number> = {};
  for (const parameter of scene.parameters) params[parameter.id] = parameter.default;
  return params;
}

export function SceneStage(props: SceneStageProps) {
  const displayed = props.previewScene ?? props.scene;
  const [params, setParams] = useState<Record<string, number>>(() => defaultParams(displayed));
  const [view, setView] = useState<ViewTransform>(IDENTITY_VIEW);

  // New scene: reset view, keep slider values for parameters that survive.
  const [previousDisplayed, setPreviousDisplayed] = useState(displayed);
  if (displayed !== previousDisplayed) {
    setPreviousDisplayed(displayed);
    const next = defaultParams(displayed);
    for (const parameter of displayed.parameters) {
      const kept = params[parameter.id];
      if (kept !== undefined) {
        next[parameter.id] = Math.min(parameter.max, Math.max(parameter.min, kept));
      }
    }
    setParams(next);
    setView(IDENTITY_VIEW);
  }

  const renderer = useStageRenderer(displayed, params, view);
  const bounds = useMemo(() => sceneToFrame(displayed, params).bounds, [displayed, params]);
  const getBounds = useCallback(() => bounds, [bounds]);
  const gestures = useViewGestures(view, setView, getBounds);

  return (
    <section className="scene-stage-panel" aria-label="Stage">
      <div className="scene-stage-head">
        <h2 data-testid="scene-title">{displayed.title}</h2>
        {props.previewScene !== null && <span className="scene-preview-badge">Preview…</span>}
      </div>
      <div
        className="scene-stage"
        data-testid="scene-stage"
        role="img"
        aria-label={`Rendered scene: ${displayed.title}. Drag to pan, pinch to zoom.`}
        {...gestures}
      >
        <canvas
          ref={renderer.canvasRef}
          data-testid="scene-canvas"
          width={STAGE_WIDTH}
          height={STAGE_HEIGHT}
          className="scene-canvas"
        />
      </div>
      <div className="scene-controls">
        <button type="button" data-testid="play-pause" onClick={renderer.togglePlay}>
          {renderer.playing ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          data-testid="seek"
          aria-label="Seek"
          min={0}
          max={renderer.duration}
          step={0.01}
          value={Math.min(renderer.time, renderer.duration)}
          onChange={(event) => renderer.seek(Number(event.target.value))}
        />
        <span className="scene-time">
          {renderer.time.toFixed(1)}s / {renderer.duration.toFixed(0)}s
        </span>
      </div>
      <div className="scene-controls">
        <button type="button" data-testid="undo" disabled={!props.canUndo} onClick={props.onUndo}>
          Undo
        </button>
        <button type="button" data-testid="redo" disabled={!props.canRedo} onClick={props.onRedo}>
          Redo
        </button>
        <span className="scene-controls-spacer" />
        <button
          type="button"
          data-testid="zoom-out"
          aria-label="Zoom out"
          onClick={() => setView((prev) => zoomView(prev, 1 / VIEW_ZOOM_STEP))}
        >
          −
        </button>
        <button
          type="button"
          data-testid="zoom-in"
          aria-label="Zoom in"
          onClick={() => setView((prev) => zoomView(prev, VIEW_ZOOM_STEP))}
        >
          +
        </button>
        <button type="button" data-testid="reset-view" onClick={() => setView(IDENTITY_VIEW)}>
          Reset view
        </button>
      </div>
      <ExportShareControls
        scene={displayed}
        params={params}
        view={view}
        pngAtSeconds={renderer.time}
      />
      <div className="scene-sliders">
        {displayed.parameters.map((parameter) => {
          const value = params[parameter.id] ?? parameter.default;
          return (
            <label key={parameter.id} className="scene-slider">
              <span>
                {parameter.label}: {value.toFixed(2)}
                {parameter.unit === undefined ? "" : ` ${parameter.unit}`}
              </span>
              <input
                type="range"
                data-testid={`param-${parameter.id}`}
                aria-label={parameter.label}
                min={parameter.min}
                max={parameter.max}
                step={parameter.step ?? (parameter.max - parameter.min) / 100}
                value={value}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setParams((prev) => ({ ...prev, [parameter.id]: next }));
                }}
              />
            </label>
          );
        })}
        {displayed.parameters.length === 0 && (
          <p className="scene-no-params">This scene has no sliders. Ask for one in chat.</p>
        )}
      </div>
    </section>
  );
}
