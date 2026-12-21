import { useCallback, useMemo, useState } from "react";
import { effectiveDurationSeconds, sceneToFrame, type Scene } from "@manimize/ir";
import type { NarrationArtifactInput } from "../artifact-ui/narrationScript";
import { ExportShareControls } from "../export-ui/ExportShareControls";
import { useStageRenderer, STAGE_HEIGHT, STAGE_WIDTH } from "./useStageRenderer";
import { SceneSliders, defaultSceneParams } from "./SceneSliders";
import { TimelinePanel } from "./TimelinePanel";
import { useViewGestures } from "./useViewGestures";
import { IDENTITY_VIEW, VIEW_ZOOM_STEP, zoomView, type ViewTransform } from "./viewTransform";

export interface SceneStageProps {
  readonly scene: Scene;
  readonly narrationArtifact?: NarrationArtifactInput | null;
  readonly previewScene: Scene | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  /** Persistence seam for timeline edits; omitted = local state only. */
  onSceneChange?(scene: Scene): void;
}

export function SceneStage(props: SceneStageProps) {
  const [editedScene, setEditedScene] = useState<Scene | null>(null);
  const [previousScene, setPreviousScene] = useState(props.scene);
  if (props.scene !== previousScene) {
    // Parent scene moved (generation/undo/edit fed back): edits superseded.
    setPreviousScene(props.scene);
    setEditedScene(null);
  }
  const displayed = props.previewScene ?? editedScene ?? props.scene;
  const handleSceneChange = (next: Scene) => {
    setEditedScene(next);
    props.onSceneChange?.(next);
  };
  const [params, setParams] = useState<Record<string, number>>(() => defaultSceneParams(displayed));
  const [view, setView] = useState<ViewTransform>(IDENTITY_VIEW);

  // New source scene: reset view, keep surviving slider values. Keyed on
  // the source, not `displayed`, so timeline edits don't reset the view.
  const sourceScene = props.previewScene ?? props.scene;
  const [previousSource, setPreviousSource] = useState(sourceScene);
  if (sourceScene !== previousSource) {
    setPreviousSource(sourceScene);
    const next = defaultSceneParams(displayed);
    for (const parameter of displayed.parameters) {
      const kept = params[parameter.id];
      if (kept !== undefined) {
        next[parameter.id] = Math.min(parameter.max, Math.max(parameter.min, kept));
      }
    }
    setParams(next);
    setView(IDENTITY_VIEW);
  }

  // Renderer clocks timeline.duration: give playback duration (duration/tempo).
  const playbackDuration = effectiveDurationSeconds(displayed);
  const playbackScene = useMemo<Scene>(
    () => ({ ...displayed, timeline: { ...displayed.timeline, duration: playbackDuration } }),
    [displayed, playbackDuration],
  );
  const renderer = useStageRenderer(playbackScene, params, view);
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
        narrationArtifact={props.narrationArtifact ?? null}
        params={params}
        view={view}
        pngAtSeconds={renderer.time}
      />
      <SceneSliders
        scene={displayed}
        params={params}
        onParamChange={(id, value) => setParams((prev) => ({ ...prev, [id]: value }))}
      />
      <TimelinePanel
        scene={displayed}
        disabled={props.previewScene !== null}
        onSceneChange={handleSceneChange}
      />
    </section>
  );
}
