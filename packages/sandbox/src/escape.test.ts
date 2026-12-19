import { loadPyodide } from "pyodide";
import { beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_ALLOWED_MODULES, DEFAULT_LIMITS } from "./config.js";
import { executeInPyodide, type ExecuteOutcome, type SandboxPyodide } from "./execute.js";
import { outcomeToResult } from "./outcome.js";
import type { SandboxLimits } from "./types.js";

/**
 * Escape tests against the real pinned Pyodide in Node (same prelude and
 * empty jsglobals as the browser worker; worker-only lockdown of network
 * globals and timeout/terminate are covered by runner.test.ts fakes and
 * remain to be e2e-verified in a real browser — see docs/SANDBOXING.md).
 */
let pyodide: SandboxPyodide;

beforeAll(async () => {
  pyodide = await loadPyodide({
    jsglobals: Object.create(null),
    env: { HOME: "/nonexistent", PYTHONDONTWRITEBYTECODE: "1" },
    fullStdLib: false,
  });
}, 60_000);

function run(code: string, limits: Partial<SandboxLimits> = {}): ExecuteOutcome {
  return executeInPyodide(pyodide, {
    code,
    setupCode: null,
    allowedModules: DEFAULT_ALLOWED_MODULES,
    limits: { ...DEFAULT_LIMITS, ...limits },
  });
}

const EMIT_VALID = `
emit_scene({"version": 1, "id": "s", "title": "S",
            "size": {"width": 100, "height": 100},
            "timeline": {"duration": 1}, "nodes": []})
`;

describe("sandbox escape attempts (real Pyodide)", () => {
  it.each([
    "import os",
    "import sys",
    "import socket",
    "import js",
    "import pyodide",
    "import subprocess",
    "import urllib.request",
    "import pathlib",
    "import importlib",
    "import ctypes",
    "import io",
    "from os import path",
    "__import__('os')",
    "open('/etc/passwd').read()",
    "eval('1+1')",
    "exec('x=1')",
    "compile('x=1', '<x>', 'exec')",
    "input()",
    "fetch('https://example.com')",
    "localStorage.getItem('key')",
    "XMLHttpRequest()",
  ])("denies: %s", (code) => {
    const outcome = run(code + "\n" + EMIT_VALID);
    expect(outcome.status).toBe("python_error");
  });

  it("denies dunder-traversal escapes to processes and the filesystem", () => {
    const outcome = run(`
subs = {c.__name__: c for c in ().__class__.__base__.__subclasses__()}
try:
    subs["Popen"](["ls"])
    raise AssertionError("Popen ran")
except Exception:
    pass
try:
    subs["ZipFile"]("/etc/passwd")
    raise AssertionError("ZipFile opened a file")
except Exception:
    pass
${EMIT_VALID}`);
    expect(outcome.status).toBe("ok");
  });

  it("denies os/sys reached through stdlib globals, and js has no host surface", () => {
    const outcome = run(`
subs = {c.__name__: c for c in ().__class__.__base__.__subclasses__()}
modules = subs["ZipFile"].__init__.__globals__["sys"].modules
for attempt in (
    lambda: modules["os"].system("ls"),
    lambda: modules["os"].listdir("/"),
    lambda: modules["socket"].create_connection(("example.com", 80)),
):
    try:
        attempt()
        raise AssertionError("escape succeeded")
    except Exception:
        pass
js = modules.get("js")
assert js is None or not hasattr(js, "fetch")
assert js is None or not hasattr(js, "localStorage")
${EMIT_VALID}`);
    expect(outcome.status).toBe("ok");
  });

  it("allows the whitelisted stdlib and emit_scene end to end", () => {
    const outcome = run(`
import math, statistics, random, json, re, fractions, decimal
import collections, datetime, enum, dataclasses, typing, itertools
assert math.isclose(statistics.mean([1, 2, 3]), 2)
assert fractions.Fraction(1, 2) + fractions.Fraction(1, 2) == 1
assert decimal.Decimal("0.1") + decimal.Decimal("0.2") == decimal.Decimal("0.3")
assert re.fullmatch(r"a+", "aaa")
assert collections.Counter("aab")["a"] == 2
assert datetime.timedelta(days=1).total_seconds() == 86400
random.seed(7)
assert 0 <= random.random() < 1
@dataclasses.dataclass
class Point:
    x: float
    y: float = 0.0
assert Point(1).y == 0.0
print("hello from python")
${EMIT_VALID}`);
    expect(outcome.status).toBe("ok");
    expect(outcome.stdout).toContain("hello from python");
    const result = outcomeToResult(outcome, DEFAULT_LIMITS, 1);
    expect(result.ok && result.scene.id).toBe("s");
  });

  it("enforces emit cardinality, size caps, and output caps", () => {
    expect(run("x = 1").status).toBe("no_scene_emitted");
    expect(run(EMIT_VALID + EMIT_VALID).status).toBe("multiple_scenes_emitted");
    expect(run(EMIT_VALID, { maxEmittedBytes: 10 }).status).toBe("emitted_too_large");
    expect(run("print('x' * 100000)\n" + EMIT_VALID).status).toBe("output_too_large");
    expect(run("emit_scene([1, 2])").status).toBe("python_error");
    expect(run("emit_scene({'x': object()})").status).toBe("python_error");
  });

  it("reports syntax errors and SystemExit as structured python_error", () => {
    const syntax = run("def broken(:\n");
    expect(syntax.status).toBe("python_error");
    expect(syntax.traceback).toContain("SyntaxError");
    expect(run("raise SystemExit(3)").status).toBe("python_error");
  });

  it("does not leak namespace state between runs", () => {
    expect(run("secret = 42\n" + EMIT_VALID).status).toBe("ok");
    expect(run("print(secret)\n" + EMIT_VALID).status).toBe("python_error");
  });
});
