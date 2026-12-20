import { describe, expect, it } from "vitest";
import { platformKindOf, platformLabelFor } from "./detect.js";

describe("platformKindOf", () => {
  const tauriRoot = { __TAURI_INTERNALS__: { invoke: () => Promise.resolve(null) } };
  it("distinguishes android Tauri, desktop Tauri, and web", () => {
    expect(platformKindOf(tauriRoot, "Mozilla/5.0 (Linux; Android 15)")).toBe("android");
    expect(platformKindOf(tauriRoot, "Mozilla/5.0 (X11; Linux x86_64)")).toBe("desktop");
    expect(platformKindOf({}, "Mozilla/5.0 (Linux; Android 15)")).toBe("web");
    expect(platformLabelFor("android")).toContain("Android Keystore");
    expect(platformLabelFor("desktop")).toContain("OS keychain");
    expect(platformLabelFor("web")).toContain("browser");
  });
});
