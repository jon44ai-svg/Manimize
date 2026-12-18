import { hashScene, type Scene } from "@manimize/ir";
import type { SceneSnapshot } from "./types.js";

/** Undo/redo over scene snapshots. Hashing is async (WebCrypto), so push is. */

export const SNAPSHOT_HISTORY_LIMIT = 50;

export class SnapshotHistory {
  readonly #limit: number;
  #entries: SceneSnapshot[] = [];
  #index = -1;

  constructor(limit: number = SNAPSHOT_HISTORY_LIMIT) {
    this.#limit = Math.max(1, Math.floor(limit));
  }

  /** Seed from persisted snapshots; the last one becomes current. */
  static fromSnapshots(
    snapshots: readonly SceneSnapshot[],
    limit: number = SNAPSHOT_HISTORY_LIMIT,
  ): SnapshotHistory {
    const history = new SnapshotHistory(limit);
    history.#entries = snapshots.slice(-history.#limit);
    history.#index = history.#entries.length - 1;
    return history;
  }

  /**
   * Record a scene. Pushing the current scene again (same hash) is a no-op;
   * pushing after undo discards the redo branch. Oldest entries drop off
   * beyond the limit.
   */
  async push(scene: Scene, at: string = new Date().toISOString()): Promise<SceneSnapshot> {
    const hash = await hashScene(scene);
    const current = this.current();
    if (current !== null && current.hash === hash) return current;
    const snapshot: SceneSnapshot = { hash, scene, at };
    this.#entries = [...this.#entries.slice(0, this.#index + 1), snapshot].slice(-this.#limit);
    this.#index = this.#entries.length - 1;
    return snapshot;
  }

  current(): SceneSnapshot | null {
    return this.#entries[this.#index] ?? null;
  }

  undo(): SceneSnapshot | null {
    if (this.#index > 0) this.#index -= 1;
    return this.current();
  }

  redo(): SceneSnapshot | null {
    if (this.#index < this.#entries.length - 1) this.#index += 1;
    return this.current();
  }

  get canUndo(): boolean {
    return this.#index > 0;
  }

  get canRedo(): boolean {
    return this.#index < this.#entries.length - 1;
  }

  /** All retained snapshots, oldest first (for persistence). */
  snapshots(): readonly SceneSnapshot[] {
    return [...this.#entries];
  }
}
