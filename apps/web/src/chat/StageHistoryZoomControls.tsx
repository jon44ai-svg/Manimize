import { IDENTITY_VIEW, VIEW_ZOOM_STEP, zoomView, type ViewTransform } from "./viewTransform";

/** Undo/redo + 2D pan/zoom controls row for the scene stage. */
export function StageHistoryZoomControls(props: {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  onViewChange(view: ViewTransform | ((prev: ViewTransform) => ViewTransform)): void;
}) {
  return (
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
        onClick={() => props.onViewChange((prev) => zoomView(prev, 1 / VIEW_ZOOM_STEP))}
      >
        −
      </button>
      <button
        type="button"
        data-testid="zoom-in"
        aria-label="Zoom in"
        onClick={() => props.onViewChange((prev) => zoomView(prev, VIEW_ZOOM_STEP))}
      >
        +
      </button>
      <button
        type="button"
        data-testid="reset-view"
        onClick={() => props.onViewChange(IDENTITY_VIEW)}
      >
        Reset view
      </button>
    </div>
  );
}
