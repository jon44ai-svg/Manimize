import { describe, expect, it } from "vitest";
import { MAX_SAVE_FILE_BYTES } from "./config.js";
import { bytesToBase64, createSaveFilePort, sanitizeFilename } from "./saveFile.js";
import type { SaveFileEnvironment, ShareAttempt } from "./saveFile.js";

interface FakeEnv extends SaveFileEnvironment {
  readonly anchored: string[];
  readonly copied: string[];
  readonly invokes: { command: string; args: Readonly<Record<string, unknown>> }[];
}

function fakeEnv(overrides: Partial<SaveFileEnvironment> = {}): FakeEnv {
  const anchored: string[] = [];
  const copied: string[] = [];
  const invokes: FakeEnv["invokes"] = [];
  return {
    tauri: null,
    anchored,
    copied,
    invokes,
    anchorDownload: (_blob, filename) => {
      anchored.push(filename);
      return true;
    },
    canShareFiles: () => false,
    shareFiles: (): Promise<ShareAttempt> => Promise.resolve("unsupported"),
    copyText: (text) => {
      copied.push(text);
      return Promise.resolve(true);
    },
    ...overrides,
  };
}

function tauriEnv(reply: (args: Readonly<Record<string, unknown>>) => unknown): FakeEnv {
  const env = fakeEnv();
  return {
    ...env,
    tauri: {
      invoke: (command, args) => {
        env.invokes.push({ command, args });
        return Promise.resolve(reply(args));
      },
    },
  };
}

describe("sanitizeFilename", () => {
  it("strips paths, leading dots, and controls; caps keeping extension", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("-..-etc-passwd");
    expect(sanitizeFilename("..hidden.json")).toBe("hidden.json");
    expect(sanitizeFilename("a/b\\c:d.json")).toBe("a-b-c-d.json");
    expect(sanitizeFilename("")).toBe("manimize-export");
    const long = sanitizeFilename(`${"x".repeat(200)}.mp4`);
    expect(long.length).toBe(120);
    expect(long.endsWith(".mp4")).toBe(true);
  });
});

describe("bytesToBase64", () => {
  it("round-trips across chunk boundaries", () => {
    const bytes = new Uint8Array(150_001).map((_, index) => index % 251);
    const decoded = Uint8Array.from(atob(bytesToBase64(bytes)), (ch) => ch.charCodeAt(0));
    expect(decoded).toEqual(bytes);
    expect(bytesToBase64(new Uint8Array())).toBe("");
  });
});

describe("saveFile selection", () => {
  it("uses the anchor download on web", async () => {
    const env = fakeEnv();
    const port = createSaveFilePort(env);
    const result = await port.saveFile({
      filename: "logs.json",
      mimeType: "application/json",
      data: "{}",
    });
    expect(result).toEqual({ kind: "saved", detail: "logs.json" });
    expect(env.anchored).toEqual(["logs.json"]);
  });

  it("invokes Rust save_export_file in Tauri with base64 bytes", async () => {
    const env = tauriEnv(() => "/storage/emulated/0/Download/manimize-logs.json");
    const port = createSaveFilePort(env);
    const req = { filename: "manimize-logs.json", mimeType: "application/json", data: "hi" };
    const result = await port.saveFile(req);
    expect(result).toEqual({
      kind: "saved",
      detail: "/storage/emulated/0/Download/manimize-logs.json",
    });
    expect(env.anchored).toEqual([]);
    const args = { filename: req.filename, mimeType: req.mimeType, base64Data: btoa("hi") };
    expect(env.invokes).toEqual([{ command: "save_export_file", args }]);
  });

  it("falls back to clipboard for text when the Rust save fails", async () => {
    const env = fakeEnv({ tauri: { invoke: () => Promise.reject(new Error("disk full")) } });
    const req = { filename: "logs.json", mimeType: "application/json", data: "log text" };
    const result = await createSaveFilePort(env).saveFile(req);
    expect(result.kind).toBe("copied");
    expect(result.detail).toContain("disk full");
    expect(env.copied).toEqual(["log text"]);
  });

  it("reports failure with reason for binary when the Rust save fails", async () => {
    const env = fakeEnv({ tauri: { invoke: () => Promise.reject("no writable directory") } });
    const req = { filename: "scene.mp4", mimeType: "video/mp4", data: new Uint8Array([1, 2, 3]) };
    const result = await createSaveFilePort(env).saveFile(req);
    expect(result).toEqual({ kind: "failed", detail: "Save failed: no writable directory" });
  });

  it("rejects oversize files before touching the platform", async () => {
    const env = fakeEnv();
    const data = new Uint8Array(MAX_SAVE_FILE_BYTES + 1);
    const result = await createSaveFilePort(env).saveFile({
      filename: "big.mp4",
      mimeType: "video/mp4",
      data,
    });
    expect(result.kind).toBe("failed");
    expect(env.anchored).toEqual([]);
  });
});

describe("shareFile", () => {
  it("shares when Web Share supports files, maps cancel", async () => {
    const shared = createSaveFilePort(
      fakeEnv({ canShareFiles: () => true, shareFiles: () => Promise.resolve("shared") }),
    );
    await expect(
      shared.shareFile({ filename: "a.gif", mimeType: "image/gif", data: new Uint8Array([1]) }),
    ).resolves.toEqual({ kind: "shared", detail: "a.gif" });
    const cancelled = createSaveFilePort(
      fakeEnv({ canShareFiles: () => true, shareFiles: () => Promise.resolve("cancelled") }),
    );
    const req = { filename: "a.gif", mimeType: "image/gif", data: new Uint8Array([1]) };
    const result = await cancelled.shareFile(req);
    expect(result.kind).toBe("cancelled");
  });

  it("falls back to saving when sharing is unsupported (Android WebView)", async () => {
    const env = tauriEnv(() => "/data/Downloads/scene.gif");
    const req = { filename: "scene.gif", mimeType: "image/gif", data: new Uint8Array([1]) };
    const result = await createSaveFilePort(env).shareFile(req);
    expect(result).toEqual({ kind: "saved", detail: "/data/Downloads/scene.gif" });
  });
});
