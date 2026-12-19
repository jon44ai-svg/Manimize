import { describe, expect, it } from "vitest";
import { createMockPythonSandbox } from "./mock-port.js";
import { pythonError, type PythonSandboxPort } from "./port.js";
import { runPythonScene } from "./run-python.js";
import { MANIM_SHIM_SOURCE } from "./shim-source.js";

const VALID_SCENE = {
  version: 1,
  id: "from-python",
  title: "From Python",
  size: { width: 1280, height: 720 },
  timeline: { duration: 2, tracks: [] },
  nodes: [{ id: "dot", kind: "circle", radius: 0.5 }],
};

const OPTIONS = { timeoutMs: null, signal: null } as const;

describe("runPythonScene", () => {
  it("validates the shim scene and passes shim source + timeout to the port", async () => {
    const mock = createMockPythonSandbox([{ scene: VALID_SCENE, stdout: "hi" }]);
    const result = await runPythonScene(mock.port, "class S(Scene): ...", OPTIONS);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.scene.id).toBe("from-python");
      expect(result.stdout).toBe("hi");
    }
    expect(mock.requests).toEqual([{ code: "class S(Scene): ...", timeoutMs: 10_000 }]);
  });

  it("maps shim unsupported errors with alternatives intact", async () => {
    const mock = createMockPythonSandbox([
      {
        envelopeJson: JSON.stringify({
          ok: false,
          error: {
            kind: "unsupported",
            message: "Unsupported: Surface",
            feature: "Surface",
            alternatives: ["Axes + axes.plot"],
            traceback: null,
          },
        }),
      },
    ]);
    const result = await runPythonScene(mock.port, "code", OPTIONS);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("unsupported");
      expect(result.error.feature).toBe("Surface");
      expect(result.error.alternatives).toEqual(["Axes + axes.plot"]);
    }
  });

  it("rejects an invalid scene from the sandbox instead of trusting it", async () => {
    const mock = createMockPythonSandbox([{ scene: { version: 1, id: "x" } }]);
    const result = await runPythonScene(mock.port, "code", OPTIONS);
    expect(!result.ok && result.error.kind).toBe("invalid-scene");
  });

  it("maps runner failure, throw, and malformed envelope to sandbox errors", async () => {
    const failed = createMockPythonSandbox([
      { error: pythonError("timeout", "python run timed out after 10000ms") },
    ]);
    const timeout = await runPythonScene(failed.port, "code", OPTIONS);
    expect(!timeout.ok && timeout.error.kind).toBe("timeout");

    const throwing: PythonSandboxPort = {
      run: () => Promise.reject(new Error("worker died")),
    };
    const thrown = await runPythonScene(throwing, "code", OPTIONS);
    expect(!thrown.ok && thrown.error.message).toContain("worker died");

    const malformed = createMockPythonSandbox([{ envelopeJson: "not json" }]);
    const bad = await runPythonScene(malformed.port, "code", OPTIONS);
    expect(!bad.ok && bad.error.kind).toBe("sandbox");
  });

  it("caps code length before touching the port", async () => {
    const mock = createMockPythonSandbox([]);
    const result = await runPythonScene(mock.port, "x".repeat(20_001), OPTIONS);
    expect(result.ok).toBe(false);
    expect(mock.requests).toEqual([]);
  });

  it("shim source defines the runner entry point", () => {
    expect(MANIM_SHIM_SOURCE).toContain("def __manimize_run__(code):");
    expect(MANIM_SHIM_SOURCE).toContain("class Scene:");
  });
});
