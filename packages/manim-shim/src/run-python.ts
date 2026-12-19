import { validateScene, type Scene } from "@manimize/ir";
import { z } from "zod";
import { MANIM_SHIM_CONFIG } from "./config.js";
import { pythonError, type PythonRunError, type PythonSandboxPort } from "./port.js";
import { MANIM_SHIM_SOURCE } from "./shim-source.js";

/**
 * Run Python code through a sandbox port and validate what comes back.
 * The port returns the shim envelope verbatim; this layer parses it,
 * re-validates the scene against @manimize/ir (never trust the
 * sandbox), and maps every failure to a structured PythonRunError the
 * chat pipeline can feed into its repair loop. Never throws.
 */

export type PythonSceneResult =
  | {
      readonly ok: true;
      readonly scene: Scene;
      readonly stdout: string;
      readonly durationMs: number;
    }
  | {
      readonly ok: false;
      readonly error: PythonRunError;
      readonly stdout: string;
      readonly durationMs: number;
    };

export interface RunPythonOptions {
  readonly timeoutMs: number | null;
  readonly signal: AbortSignal | null;
}

const shimErrorSchema = z.strictObject({
  kind: z.enum(["unsupported", "syntax", "runtime", "no-scene"]),
  message: z.string(),
  feature: z.string().nullable(),
  alternatives: z.array(z.string()),
  traceback: z.string().nullable(),
});

const shimEnvelopeSchema = z.union([
  z.strictObject({ ok: z.literal(true), scene: z.unknown() }),
  z.strictObject({ ok: z.literal(false), error: shimErrorSchema }),
]);

function failed(error: PythonRunError, stdout: string, durationMs: number): PythonSceneResult {
  return {
    ok: false,
    error,
    stdout: stdout.slice(0, MANIM_SHIM_CONFIG.maxStdoutChars),
    durationMs,
  };
}

export async function runPythonScene(
  port: PythonSandboxPort,
  code: string,
  options: RunPythonOptions,
): Promise<PythonSceneResult> {
  if (code.length > MANIM_SHIM_CONFIG.maxCodeChars) {
    return failed(
      pythonError(
        "sandbox",
        `python code is ${code.length} chars, over the cap of ${MANIM_SHIM_CONFIG.maxCodeChars}`,
      ),
      "",
      0,
    );
  }
  let outcome;
  try {
    outcome = await port.run({
      code,
      shimSource: MANIM_SHIM_SOURCE,
      timeoutMs: options.timeoutMs ?? MANIM_SHIM_CONFIG.defaultTimeoutMs,
      signal: options.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return failed(pythonError("sandbox", `sandbox runner failed: ${message}`), "", 0);
  }
  if (outcome.status === "failed") {
    return failed(outcome.error, outcome.stdout, outcome.durationMs);
  }
  const bytes = new TextEncoder().encode(outcome.envelopeJson).length;
  if (bytes > MANIM_SHIM_CONFIG.maxEnvelopeBytes) {
    return failed(
      pythonError("sandbox", `shim envelope is ${bytes} bytes, over the cap`),
      outcome.stdout,
      outcome.durationMs,
    );
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(outcome.envelopeJson);
  } catch {
    return failed(
      pythonError("sandbox", "sandbox returned a non-JSON shim envelope"),
      outcome.stdout,
      outcome.durationMs,
    );
  }
  const envelope = shimEnvelopeSchema.safeParse(parsedJson);
  if (!envelope.success) {
    return failed(
      pythonError("sandbox", "sandbox returned a malformed shim envelope"),
      outcome.stdout,
      outcome.durationMs,
    );
  }
  if (!envelope.data.ok) {
    const shimError = envelope.data.error;
    return failed(
      pythonError(shimError.kind, shimError.message, {
        feature: shimError.feature,
        alternatives: shimError.alternatives,
        traceback: shimError.traceback,
      }),
      outcome.stdout,
      outcome.durationMs,
    );
  }
  const validated = validateScene(envelope.data.scene);
  if (!validated.ok) {
    return failed(
      pythonError(
        "invalid-scene",
        `shim produced an invalid scene: ${validated.error.issues
          .map((entry) => `${entry.path}: ${entry.message}`)
          .join("; ")}`,
      ),
      outcome.stdout,
      outcome.durationMs,
    );
  }
  return {
    ok: true,
    scene: validated.scene,
    stdout: outcome.stdout.slice(0, MANIM_SHIM_CONFIG.maxStdoutChars),
    durationMs: outcome.durationMs,
  };
}
