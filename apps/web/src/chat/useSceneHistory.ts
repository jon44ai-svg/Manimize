import { useCallback, useState } from "react";
import type { Scene } from "@manimize/ir";
import { starterScene } from "./starterScene";

export interface SceneHistory {
  readonly scene: Scene;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  push(scene: Scene): void;
  /** Replace current entry in place (timeline edits; no undo step). */
  replace(scene: Scene): void;
  reset(scene: Scene): void;
  undo(): void;
  redo(): void;
}

/** Scene undo/redo stack; pushing truncates any redo branch. */
export function useSceneHistory(): SceneHistory {
  const [history, setHistory] = useState<readonly Scene[]>(() => [starterScene()]);
  const [index, setIndex] = useState(0);
  const scene = history[index] ?? history[0] ?? starterScene();

  const push = useCallback(
    (next: Scene) => {
      setHistory((prev) => [...prev.slice(0, index + 1), next]);
      setIndex(index + 1);
    },
    [index],
  );

  const replace = useCallback(
    (next: Scene) => {
      setHistory((prev) => prev.map((entry, i) => (i === index ? next : entry)));
    },
    [index],
  );

  const reset = useCallback((next: Scene) => {
    setHistory([next]);
    setIndex(0);
  }, []);

  const undo = useCallback(() => {
    setIndex((current) => Math.max(0, current - 1));
  }, []);

  const redo = useCallback(() => {
    setIndex((current) => Math.min(history.length - 1, current + 1));
  }, [history.length]);

  return {
    scene,
    canUndo: index > 0,
    canRedo: index < history.length - 1,
    push,
    replace,
    reset,
    undo,
    redo,
  };
}
