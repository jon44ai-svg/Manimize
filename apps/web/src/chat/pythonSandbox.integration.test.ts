import { runPythonScene } from "@manimize/manim-shim";
import {
  DEFAULT_ALLOWED_MODULES,
  DEFAULT_LIMITS,
  executeInPyodide,
  outcomeToResult,
  resolveLimits,
  type SandboxPyodide,
  type SandboxRunner,
} from "@manimize/sandbox";
import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, it } from "vitest";
import { createPythonSandboxPort } from "./pythonSandbox";

/**
 * M4 end-to-end in Node: real pinned Pyodide + real shim source as
 * trusted setupCode + adapter wrapper + runPythonScene validation.
 * The browser worker path is covered by e2e/python.spec.ts; escape
 * attempts here prove the restricted user tier inside the shim.
 */
let pyodide: SandboxPyodide;

beforeAll(async () => {
  pyodide = await loadPyodide({
    jsglobals: Object.create(null),
    env: { HOME: "/nonexistent", PYTHONDONTWRITEBYTECODE: "1" },
    fullStdLib: false,
  });
}, 60_000);

function inProcessRunner(): SandboxRunner {
  return {
    run: (request) => {
      const limits = resolveLimits(DEFAULT_LIMITS, request.limits) ?? DEFAULT_LIMITS;
      const outcome = executeInPyodide(pyodide, {
        code: request.code,
        setupCode: request.setupCode ?? null,
        allowedModules: DEFAULT_ALLOWED_MODULES,
        limits,
      });
      return Promise.resolve(outcomeToResult(outcome, limits, 1));
    },
    dispose: () => undefined,
  };
}

function run(code: string) {
  const port = createPythonSandboxPort(() => Promise.resolve(inProcessRunner()));
  return runPythonScene(port, code, { timeoutMs: 5_000, signal: null });
}

describe("python shim in real Pyodide (adapter integration)", () => {
  it("compiles a manim-style scene with slider-bound plot to IR", async () => {
    const result = await run(`
from manim import *
class SineScene(Scene):
    def construct(self):
        axes = Axes(x_range=[-6.28, 6.28], y_range=[-1.4, 1.4])
        freq = ValueTracker(1, name="freq", min=0.2, max=4, step=0.1)
        curve = axes.plot(lambda x: sin(freq.get_value() * x), color=BLUE)
        self.play(Create(axes), run_time=1)
        self.play(Create(curve), run_time=2)
        self.wait(1)
`);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.scene.id).toBe("sine-scene");
    expect(result.scene.parameters.map((param) => param.id)).toEqual(["freq"]);
    const plot = result.scene.nodes.find((node) => node.kind === "plot");
    expect(plot?.kind === "plot" && plot.expression).toBe("sin((freq * x))");
  });

  it("import numpy / import math work through the restricted importer", async () => {
    const result = await run(`
import math
import numpy as np
class S(Scene):
    def construct(self):
        axes = Axes()
        self.add(axes, axes.plot(lambda x: np.cos(x) + math.pi * 0))
`);
    expect(result.ok).toBe(true);
  });

  it("unsupported features return structured alternatives for repair", async () => {
    const result = await run(`
class S(Scene):
    def construct(self):
        self.add(Surface())
`);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("unsupported");
    expect(result.error.alternatives.length).toBeGreaterThan(0);
  });

  it.each([
    "import os",
    "import sys",
    "import socket",
    "import js",
    "import subprocess",
    "from os import path",
    "__import__('os')",
    "open('/etc/passwd').read()",
    "eval('1+1')",
    "exec('x=1')",
    "compile('x=1', '<x>', 'exec')",
    "fetch('https://example.com')",
    "globals()",
  ])("denies escape attempt: %s", async (attempt) => {
    const result = await run(`
${attempt}
class S(Scene):
    def construct(self):
        self.wait(1)
`);
    expect(result.ok).toBe(false);
  });

  it("denies escapes inside construct() too", async () => {
    const result = await run(`
class S(Scene):
    def construct(self):
        data = open("/etc/passwd").read()
        self.add(Text(data))
`);
    expect(result.ok).toBe(false);
  });
});
