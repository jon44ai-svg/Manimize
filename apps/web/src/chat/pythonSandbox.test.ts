import { describe, expect, it } from "vitest";
import type { SandboxRequest, SandboxResult, SandboxRunner } from "@manimize/sandbox";
import { buildWrapperCode, createPythonSandboxPort, ENVELOPE_MARKER } from "./pythonSandbox";

/** Adapter unit tests with a fake sandbox runner (real Pyodide: integration test). */

const SCENE_JSON = '{"version":1,"id":"s","title":"S"}';

function fakeRunner(result: SandboxResult): {
  runner: SandboxRunner;
  requests: SandboxRequest[];
  disposed: () => boolean;
} {
  const requests: SandboxRequest[] = [];
  let disposed = false;
  return {
    requests,
    disposed: () => disposed,
    runner: {
      run: (request) => {
        requests.push(request);
        return Promise.resolve(result);
      },
      dispose: () => {
        disposed = true;
      },
    },
  };
}

function okResult(): SandboxResult {
  return {
    ok: true,
    scene: JSON.parse(SCENE_JSON),
    emittedJson: SCENE_JSON,
    stdout: "hi\n",
    stderr: "",
    durationMs: 12,
  };
}

const REQUEST = {
  code: "class S(Scene):\n    pass",
  shimSource: "# shim",
  timeoutMs: 5_000,
  signal: null,
};

describe("python sandbox adapter", () => {
  it("passes shim as trusted setupCode and wraps user code as a JSON literal", async () => {
    const fake = fakeRunner(okResult());
    const port = createPythonSandboxPort(() => Promise.resolve(fake.runner));
    const outcome = await port.run(REQUEST);
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]?.setupCode).toBe("# shim");
    expect(fake.requests[0]?.code).toContain("__manimize_run__");
    expect(fake.requests[0]?.code).toContain(JSON.stringify(REQUEST.code));
    expect(fake.requests[0]?.limits).toEqual({ timeoutMs: 5_000 });
    expect(outcome).toEqual({
      status: "completed",
      envelopeJson: `{"ok":true,"scene":${SCENE_JSON}}`,
      stdout: "hi\n",
      durationMs: 12,
    });
  });

  it("wrapper raises with the envelope marker on shim failure", () => {
    const wrapper = buildWrapperCode("x = 1");
    expect(wrapper).toContain("emit_scene");
    expect(wrapper).toContain(ENVELOPE_MARKER);
  });

  it("recovers the structured shim envelope from the wrapper traceback", async () => {
    const envelope = '{"ok":false,"error":{"kind":"unsupported","message":"no"}}';
    const fake = fakeRunner({
      ok: false,
      error: {
        code: "python_error",
        message: "Python raised RuntimeError.",
        traceback: `Traceback...\nRuntimeError: ${ENVELOPE_MARKER}${envelope}\n`,
      },
      stdout: "",
      stderr: "",
      durationMs: 3,
    });
    const port = createPythonSandboxPort(() => Promise.resolve(fake.runner));
    const outcome = await port.run(REQUEST);
    expect(outcome.status).toBe("completed");
    expect(outcome.status === "completed" && outcome.envelopeJson).toBe(envelope);
  });

  it("maps timeout and invalid_scene to structured python errors", async () => {
    const timeout = fakeRunner({
      ok: false,
      error: { code: "timeout", message: "too slow" },
      stdout: "",
      stderr: "",
      durationMs: 5_000,
    });
    const portA = createPythonSandboxPort(() => Promise.resolve(timeout.runner));
    const outcomeA = await portA.run(REQUEST);
    expect(outcomeA.status === "failed" && outcomeA.error.kind).toBe("timeout");

    const invalid = fakeRunner({
      ok: false,
      error: {
        code: "invalid_scene",
        message: "bad scene",
        issues: [{ code: "schema", path: "nodes[0]", message: "unknown kind" }],
      },
      stdout: "",
      stderr: "",
      durationMs: 1,
    });
    const portB = createPythonSandboxPort(() => Promise.resolve(invalid.runner));
    const outcomeB = await portB.run(REQUEST);
    expect(outcomeB.status === "failed" && outcomeB.error.kind).toBe("invalid-scene");
    expect(outcomeB.status === "failed" && outcomeB.error.message).toContain("nodes[0]");
  });

  it("abort cancels the run and disposes the runner", async () => {
    let disposed = false;
    const runner: SandboxRunner = {
      run: () => new Promise<SandboxResult>(() => undefined),
      dispose: () => {
        disposed = true;
      },
    };
    const port = createPythonSandboxPort(() => Promise.resolve(runner));
    const controller = new AbortController();
    const pending = port.run({ ...REQUEST, signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 0)); // runner started
    controller.abort();
    const outcome = await pending;
    expect(outcome.status).toBe("failed");
    expect(disposed).toBe(true);
  });
});
