/**
 * Main-thread ⇄ GIF worker messages. Frame buffers are transferred
 * (zero-copy); the finished GIF buffer is transferred back. Both sides
 * narrow `unknown` message data with the guards below — no casts.
 */
export type GifWorkerRequest =
  | {
      readonly type: "init";
      readonly width: number;
      readonly height: number;
      readonly transparent: boolean;
      readonly fps: number;
    }
  | { readonly type: "frame"; readonly buffer: ArrayBuffer }
  | { readonly type: "finish" };

export type GifWorkerResponse =
  | { readonly type: "progress"; readonly framesDone: number }
  | { readonly type: "done"; readonly buffer: ArrayBuffer }
  | { readonly type: "error"; readonly message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isGifWorkerRequest(value: unknown): value is GifWorkerRequest {
  if (!isRecord(value)) return false;
  switch (value["type"]) {
    case "init":
      return (
        typeof value["width"] === "number" &&
        typeof value["height"] === "number" &&
        typeof value["transparent"] === "boolean" &&
        typeof value["fps"] === "number"
      );
    case "frame":
      return value["buffer"] instanceof ArrayBuffer;
    case "finish":
      return true;
    default:
      return false;
  }
}

export function isGifWorkerResponse(value: unknown): value is GifWorkerResponse {
  if (!isRecord(value)) return false;
  switch (value["type"]) {
    case "progress":
      return typeof value["framesDone"] === "number";
    case "done":
      return value["buffer"] instanceof ArrayBuffer;
    case "error":
      return typeof value["message"] === "string";
    default:
      return false;
  }
}
