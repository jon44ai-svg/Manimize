import { useEffect, useRef } from "react";
import { effectiveDurationSeconds, sceneToFrame, type Scene } from "@manimize/ir";
import { Canvas2dRenderer } from "@manimize/renderer";
import { SCENE_CARD_THUMB_HEIGHT, SCENE_CARD_THUMB_WIDTH } from "./config";

export interface SceneCardProps {
  readonly scene: Scene;
  onOpenStage(): void;
  onExport(): void;
  onShare(): void;
}

function defaultParams(scene: Scene): Record<string, number> {
  const params: Record<string, number> = {};
  for (const parameter of scene.parameters) params[parameter.id] = parameter.default;
  return params;
}

/**
 * Inline built-scene card in chat: title, one rendered frame at
 * t=duration/2 as thumbnail, and stage/export/share entry points.
 * Export/share open the stage panel's existing controls (reusing
 * ExportShareControls here would duplicate its testids).
 */
export function SceneCard(props: SceneCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scene = props.scene;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const renderer = new Canvas2dRenderer({ drawTex: true });
    try {
      renderer.mount(canvas);
      renderer.resize(
        SCENE_CARD_THUMB_WIDTH,
        SCENE_CARD_THUMB_HEIGHT,
        Math.min(window.devicePixelRatio || 1, 2),
      );
      const params = defaultParams(scene);
      const atSeconds = Math.max(0.1, effectiveDurationSeconds(scene)) / 2;
      renderer.setScene(sceneToFrame(scene, params, atSeconds));
      renderer.render(atSeconds, params);
    } catch {
      // Thumbnail is decorative; the stage remains the real renderer.
    }
    return () => renderer.dispose();
  }, [scene]);

  return (
    <div className="scene-card" data-testid="scene-card">
      <canvas
        ref={canvasRef}
        width={SCENE_CARD_THUMB_WIDTH}
        height={SCENE_CARD_THUMB_HEIGHT}
        className="scene-card-thumb"
        role="img"
        aria-label={`Preview of ${scene.title}`}
      />
      <div className="scene-card-body">
        <p className="scene-card-title">{scene.title}</p>
        <div className="scene-card-actions">
          <button type="button" data-testid="scene-card-open" onClick={props.onOpenStage}>
            Open stage
          </button>
          <button type="button" data-testid="scene-card-export" onClick={props.onExport}>
            Export
          </button>
          <button type="button" data-testid="scene-card-share" onClick={props.onShare}>
            Share
          </button>
        </div>
      </div>
    </div>
  );
}
