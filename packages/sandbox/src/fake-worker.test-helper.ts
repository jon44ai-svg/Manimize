import type { SandboxWorkerLike } from "./options.js";
import type { SandboxWorkerRequest, SandboxWorkerResponse } from "./protocol.js";

export const VALID_SCENE_JSON = JSON.stringify({
  version: 1,
  id: "s",
  title: "S",
  size: { width: 100, height: 100 },
  timeline: { duration: 1 },
  nodes: [],
});

export type FakeBehavior =
  | "ok"
  | "invalid_scene"
  | "hang_loaded"
  | "hang_loading"
  | "load_error"
  | "crash";

export class FakeWorker implements SandboxWorkerLike {
  terminated = false;
  requests: SandboxWorkerRequest[] = [];
  readonly #listeners = new Map<
    string,
    Set<(event: { data?: unknown; message?: string }) => void>
  >();
  readonly #behavior: FakeBehavior;

  constructor(behavior: FakeBehavior) {
    this.#behavior = behavior;
  }

  postMessage(message: SandboxWorkerRequest): void {
    this.requests.push(message);
    queueMicrotask(() => this.#respond(message.id));
  }

  terminate(): void {
    this.terminated = true;
  }

  addEventListener(
    type: "message" | "error",
    listener: (event: { data?: unknown; message?: string }) => void,
  ): void {
    const set = this.#listeners.get(type) ?? new Set();
    set.add(listener);
    this.#listeners.set(type, set);
  }

  removeEventListener(
    type: "message" | "error",
    listener: (event: { data?: unknown; message?: string }) => void,
  ): void {
    this.#listeners.get(type)?.delete(listener);
  }

  #emit(type: "message" | "error", event: { data?: unknown; message?: string }): void {
    for (const listener of this.#listeners.get(type) ?? []) listener(event);
  }

  #respond(id: number): void {
    const send = (data: SandboxWorkerResponse): void => this.#emit("message", { data });
    if (this.#behavior === "hang_loading") return;
    if (this.#behavior === "load_error") {
      send({ type: "load_error", id, message: "cdn unreachable" });
      return;
    }
    if (this.#behavior === "crash") {
      this.#emit("error", { message: "worker died" });
      return;
    }
    send({ type: "loaded", id });
    if (this.#behavior === "hang_loaded") return;
    send({
      type: "result",
      id,
      outcome: {
        status: "ok",
        emittedJson: this.#behavior === "ok" ? VALID_SCENE_JSON : '{"version":99}',
        errorType: null,
        traceback: null,
        stdout: "hi\n",
        stderr: "",
      },
    });
  }
}
