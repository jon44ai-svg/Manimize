import { spawnSync } from "node:child_process";
import { validateScene, type Scene } from "@manimize/ir";
import { MANIM_SHIM_SOURCE } from "./shim-source.js";

/**
 * Golden tests: run the shim under CPython3 (the same source a
 * Pyodide runner execs), then validate the emitted IR against the
 * Zod schema. Skipped only when python3 is absent from the machine.
 */

export const pythonAvailable = spawnSync("python3", ["--version"]).status === 0;

const DRIVER = [
  "import json, sys",
  "payload = json.load(sys.stdin)",
  "namespace = {}",
  "exec(payload['shim'], namespace)",
  "print(namespace['__manimize_run__'](payload['code']))",
].join("\n");

interface ShimError {
  readonly kind: string;
  readonly message: string;
  readonly feature: string | null;
  readonly alternatives: readonly string[];
}

type ShimEnvelope =
  | { readonly ok: true; readonly scene: Scene }
  | { readonly ok: false; readonly error: ShimError };

export function runShim(code: string): ShimEnvelope {
  const result = spawnSync("python3", ["-c", DRIVER], {
    input: JSON.stringify({ shim: MANIM_SHIM_SOURCE, code }),
    encoding: "utf8",
    timeout: 30_000,
  });
  if (result.status !== 0) throw new Error(`python3 failed: ${result.stderr}`);
  const parsed: unknown = JSON.parse(result.stdout);
  if (typeof parsed !== "object" || parsed === null || !("ok" in parsed)) {
    throw new Error(`malformed envelope: ${result.stdout}`);
  }
  if (parsed.ok === true && "scene" in parsed) {
    const validated = validateScene(parsed.scene);
    if (!validated.ok) throw new Error(`invalid IR: ${validated.error.message}`);
    return { ok: true, scene: validated.scene };
  }
  if (parsed.ok === false && "error" in parsed) {
    const error = parsed.error;
    if (
      typeof error !== "object" ||
      error === null ||
      !("kind" in error) ||
      typeof error.kind !== "string" ||
      !("message" in error) ||
      typeof error.message !== "string" ||
      !("feature" in error) ||
      (typeof error.feature !== "string" && error.feature !== null) ||
      !("alternatives" in error) ||
      !Array.isArray(error.alternatives)
    ) {
      throw new Error("malformed error");
    }
    const alternatives = error.alternatives.filter(
      (entry): entry is string => typeof entry === "string",
    );
    return {
      ok: false,
      error: { kind: error.kind, message: error.message, feature: error.feature, alternatives },
    };
  }
  throw new Error(`malformed envelope: ${result.stdout}`);
}

export function sceneOf(code: string): Scene {
  const envelope = runShim(code);
  if (!envelope.ok) throw new Error(`expected scene, got ${envelope.error.message}`);
  return envelope.scene;
}
