import { isGifWorkerResponse, type GifWorkerRequest } from "./gif-protocol";
import { ExportError, type ExportOptions } from "./types";
import type { ResolvedExportPlan } from "./validate";

/**
 * One GIF worker's lifecycle: init, progress acks with backpressure
 * waiters, done/error settlement, abort → terminate + cancelled.
 */
export class GifWorkerSession {
  readonly worker: Worker;
  readonly done: Promise<Uint8Array>;
  readonly #plan: ResolvedExportPlan;
  readonly #options: ExportOptions;
  #acked = 0;
  #settled = false;
  #ackWaiters: { target: number; resolve: () => void }[] = [];
  #resolveDone: (bytes: Uint8Array) => void = () => undefined;
  #rejectDone: (error: ExportError) => void = () => undefined;

  constructor(plan: ResolvedExportPlan, options: ExportOptions) {
    this.#plan = plan;
    this.#options = options;
    this.worker = new Worker(new URL("./gif-worker.ts", import.meta.url), { type: "module" });
    this.done = new Promise<Uint8Array>((resolve, reject) => {
      this.#resolveDone = resolve;
      this.#rejectDone = reject;
    });
    options.signal.addEventListener(
      "abort",
      () => this.#fail(new ExportError("cancelled", "Export cancelled.")),
      { once: true },
    );
    this.worker.addEventListener("message", (event: MessageEvent<unknown>) => {
      this.#onMessage(event.data);
    });
    this.worker.addEventListener("error", (event) => {
      this.#fail(new ExportError("encode-failed", `GIF worker error: ${event.message}`));
    });
    const init: GifWorkerRequest = {
      type: "init",
      width: plan.width,
      height: plan.height,
      transparent: plan.transparentBackground,
      fps: plan.fps,
    };
    this.worker.postMessage(init);
  }

  framesAcked(): number {
    return this.#acked;
  }

  waitForAck(target: number): Promise<void> {
    if (this.#acked >= target || this.#settled) return Promise.resolve();
    return new Promise<void>((resolve) => this.#ackWaiters.push({ target, resolve }));
  }

  #onMessage(data: unknown): void {
    if (!isGifWorkerResponse(data)) {
      this.#fail(new ExportError("encode-failed", "GIF worker sent a malformed response."));
      return;
    }
    if (data.type === "progress") this.#onProgress(data.framesDone);
    else if (data.type === "done") this.#onDone(data.buffer);
    else this.#fail(new ExportError("encode-failed", `GIF encoding failed: ${data.message}`));
  }

  #onProgress(framesDone: number): void {
    this.#acked = framesDone;
    this.#options.onProgress({
      phase: "encoding",
      framesDone,
      framesTotal: this.#plan.frameCount,
    });
    const ready = this.#ackWaiters.filter((waiter) => framesDone >= waiter.target);
    this.#ackWaiters = this.#ackWaiters.filter((waiter) => framesDone < waiter.target);
    for (const waiter of ready) waiter.resolve();
  }

  #onDone(buffer: ArrayBuffer): void {
    if (this.#settled) return;
    this.#settled = true;
    this.worker.terminate();
    this.#resolveDone(new Uint8Array(buffer));
  }

  #fail(error: ExportError): void {
    if (this.#settled) return;
    this.#settled = true;
    this.worker.terminate();
    for (const waiter of this.#ackWaiters.splice(0)) waiter.resolve();
    this.#rejectDone(error);
  }
}
