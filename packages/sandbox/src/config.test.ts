import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIMITS,
  HARD_LIMITS,
  isDeniedModule,
  resolveAllowedModules,
  resolveLimits,
} from "./config.js";
import { isSandboxWorkerRequest, isSandboxWorkerResponse } from "./protocol.js";

describe("sandbox config", () => {
  it("clamps limits to hard caps and rejects non-positive values", () => {
    expect(resolveLimits(DEFAULT_LIMITS, { timeoutMs: 60_000 })?.timeoutMs).toBe(5_000);
    expect(resolveLimits(DEFAULT_LIMITS, { timeoutMs: 250 })?.timeoutMs).toBe(250);
    expect(resolveLimits(DEFAULT_LIMITS, { timeoutMs: 0 })).toBeNull();
    expect(resolveLimits(DEFAULT_LIMITS, { maxCodeBytes: Number.NaN })).toBeNull();
    expect(HARD_LIMITS.timeoutMs).toBe(5_000);
  });

  it("merges extra modules but fails closed on denied or malformed names", () => {
    expect(resolveAllowedModules(["calendar"])).toContain("calendar");
    expect(resolveAllowedModules(undefined)).toContain("math");
    expect(resolveAllowedModules(["os"])).toBeNull();
    expect(resolveAllowedModules(["urllib.request"])).toBeNull();
    expect(resolveAllowedModules(["not a module"])).toBeNull();
    expect(isDeniedModule("js")).toBe(true);
    expect(isDeniedModule("math")).toBe(false);
  });

  it("narrows worker protocol messages", () => {
    expect(
      isSandboxWorkerRequest({
        type: "run",
        id: 1,
        code: "x=1",
        setupCode: null,
        limits: DEFAULT_LIMITS,
        allowedModules: ["math"],
        indexURL: "https://example.invalid/",
      }),
    ).toBe(true);
    expect(isSandboxWorkerRequest({ type: "run", id: "1" })).toBe(false);
    expect(isSandboxWorkerResponse({ type: "loaded", id: 1 })).toBe(true);
    expect(isSandboxWorkerResponse({ type: "result", id: 1, outcome: {} })).toBe(false);
    expect(isSandboxWorkerResponse(null)).toBe(false);
  });
});
