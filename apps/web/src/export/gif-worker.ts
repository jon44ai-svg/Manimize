import { GifFrameEncoder } from "./gif-encode";
import { isGifWorkerRequest, type GifWorkerResponse } from "./gif-protocol";

/**
 * GIF encoding worker (Vite module worker). Quantize/palette/LZW run
 * here so the UI thread only renders frames. Cancellation is
 * worker.terminate() from the main thread — no cooperative flag needed.
 */
interface WorkerScope {
  postMessage(message: GifWorkerResponse, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
}

function isWorkerScope(value: unknown): value is WorkerScope {
  return (
    typeof value === "object" &&
    value !== null &&
    "postMessage" in value &&
    "addEventListener" in value
  );
}

const scope: unknown = globalThis;
if (!isWorkerScope(scope)) throw new Error("gif-worker must run in a Web Worker");

let encoder: GifFrameEncoder | null = null;

scope.addEventListener("message", (event) => {
  try {
    if (!isGifWorkerRequest(event.data)) throw new Error("Malformed GIF worker request.");
    const request = event.data;
    switch (request.type) {
      case "init":
        encoder = new GifFrameEncoder(
          request.width,
          request.height,
          request.transparent,
          request.fps,
        );
        break;
      case "frame": {
        if (encoder === null) throw new Error("GIF frame received before init.");
        encoder.addFrame(new Uint8ClampedArray(request.buffer));
        scope.postMessage({ type: "progress", framesDone: encoder.framesWritten });
        break;
      }
      case "finish": {
        if (encoder === null) throw new Error("GIF finish received before init.");
        const bytes = encoder.finish();
        encoder = null;
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        if (!(buffer instanceof ArrayBuffer)) throw new Error("GIF bytes are not transferable.");
        scope.postMessage({ type: "done", buffer }, [buffer]);
        break;
      }
    }
  } catch (error) {
    scope.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
});
