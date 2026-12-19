import { describe, expect, it } from "vitest";
import { FakeWorker, type FakeBehavior } from "./fake-worker.test-helper.js";
import { createPyodideSandboxRunner } from "./worker-runner.js";

function runnerWith(behaviors: FakeBehavior[], freshWorkerPerRun?: boolean) {
  const workers: FakeWorker[] = [];
  const runner = createPyodideSandboxRunner({
    ...(freshWorkerPerRun !== undefined ? { freshWorkerPerRun } : {}),
    workerFactory: () => {
      const worker = new FakeWorker(behaviors[workers.length] ?? "ok");
      workers.push(worker);
      return worker;
    },
  });
  return { runner, workers };
}

describe("PyodideSandboxRunner (fake worker)", () => {
  it("returns the host-validated scene and terminates the fresh worker", async () => {
    const { runner, workers } = runnerWith(["ok", "ok"]);
    const first = await runner.run({ code: "emit_scene({})" });
    const second = await runner.run({ code: "emit_scene({})" });
    expect(first.ok && first.scene.id).toBe("s");
    expect(first.ok && first.stdout).toBe("hi\n");
    expect(second.ok).toBe(true);
    expect(workers).toHaveLength(2);
    expect(workers.every((w) => w.terminated)).toBe(true);
  });

  it("rejects emitted IR that fails @manimize/ir validation", async () => {
    const { runner } = runnerWith(["invalid_scene"]);
    const result = await runner.run({ code: "emit_scene({})" });
    expect(!result.ok && result.error.code).toBe("invalid_scene");
    expect(!result.ok && (result.error.issues?.length ?? 0)).toBeGreaterThan(0);
  });

  it("clamps the execution cap to the 5s hard ceiling", async () => {
    const { runner, workers } = runnerWith(["ok"]);
    await runner.run({ code: "x=1", limits: { timeoutMs: 999_999 } });
    expect(workers[0]?.requests[0]?.limits.timeoutMs).toBe(5_000);
  });

  it("terminates and respawns after an execution timeout (reuse mode)", async () => {
    const { runner, workers } = runnerWith(["hang_loaded", "ok"], false);
    const timedOut = await runner.run({ code: "while True: pass", limits: { timeoutMs: 30 } });
    expect(!timedOut.ok && timedOut.error.code).toBe("timeout");
    expect(workers[0]?.terminated).toBe(true);
    const next = await runner.run({ code: "emit_scene({})" });
    expect(next.ok).toBe(true);
    expect(workers).toHaveLength(2);
  });

  it("times out a worker that never finishes loading", async () => {
    const { runner, workers } = runnerWith(["hang_loading"]);
    const result = await runner.run({ code: "x=1", limits: { loadTimeoutMs: 30 } });
    expect(!result.ok && result.error.code).toBe("load_timeout");
    expect(workers[0]?.terminated).toBe(true);
  });

  it("surfaces load failures and worker crashes as structured errors", async () => {
    const load = runnerWith(["load_error"]);
    const loadResult = await load.runner.run({ code: "x=1" });
    expect(!loadResult.ok && loadResult.error.code).toBe("load_failed");
    const crash = runnerWith(["crash"]);
    const crashResult = await crash.runner.run({ code: "x=1" });
    expect(!crashResult.ok && crashResult.error.code).toBe("worker_failed");
  });

  it("fails closed before spawning on bad requests", async () => {
    const { runner, workers } = runnerWith(["ok"]);
    const tooLarge = await runner.run({ code: "x".repeat(70_000) });
    expect(!tooLarge.ok && tooLarge.error.code).toBe("code_too_large");
    const badLimits = await runner.run({ code: "x=1", limits: { timeoutMs: -1 } });
    expect(!badLimits.ok && badLimits.error.code).toBe("invalid_request");
    expect(workers).toHaveLength(0);
    const denied = createPyodideSandboxRunner({
      allowedModules: ["os"],
      workerFactory: () => new FakeWorker("ok"),
    });
    const deniedResult = await denied.run({ code: "import os" });
    expect(!deniedResult.ok && deniedResult.error.code).toBe("invalid_request");
  });

  it("dispose cancels an in-flight run and rejects later runs", async () => {
    const { runner } = runnerWith(["hang_loaded"]);
    const pending = runner.run({ code: "while True: pass", limits: { timeoutMs: 60_000 } });
    await new Promise((resolve) => setTimeout(resolve, 10));
    runner.dispose();
    const result = await pending;
    expect(!result.ok && result.error.code).toBe("disposed");
    const later = await runner.run({ code: "x=1" });
    expect(!later.ok && later.error.code).toBe("disposed");
  });
});
