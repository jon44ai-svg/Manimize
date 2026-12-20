import { describe, expect, it } from "vitest";
import { detectPlatformKind, platformKindLabel } from "./detect.js";

describe("detectPlatformKind", () => {
  const tauriRoot = { __TAURI_INTERNALS__: { invoke: () => Promise.resolve(null) } };
  it("Android Tauri is labeled Android, never Desktop", () => {
    const kind = detectPlatformKind(tauriRoot, "Mozilla/5.0 (Linux; Android 15; RMX3741)");
    expect(kind).toBe("android-tauri");
    expect(platformKindLabel(kind)).toContain("Android app");
    expect(platformKindLabel(kind)).not.toContain("Desktop");
  });
  it("desktop Tauri and web keep their labels", () => {
    expect(detectPlatformKind(tauriRoot, "Mozilla/5.0 (X11; Linux x86_64)")).toBe("desktop-tauri");
    expect(detectPlatformKind({}, "Mozilla/5.0 (Linux; Android 15)")).toBe("android-web");
    expect(detectPlatformKind({}, "Mozilla/5.0 (Macintosh)")).toBe("web");
  });
});
