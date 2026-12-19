import { LlmError } from "@manimize/llm";
import { errorMessage, scrubSecrets } from "../errors";

/**
 * Settings "test" actions, built on the existing client seams
 * (listModels / decide) so they exercise exactly what generation will use.
 * Results are display-ready; keys are scrubbed from every message and are
 * never logged.
 */
export interface ConnectionTestResult {
  readonly ok: boolean;
  readonly headline: string;
  readonly detail: string | null;
}

/** Map a thrown client error to a headline (with HTTP status) + detail. */
export function describeTestError(
  error: unknown,
  secrets: readonly (string | null)[],
): ConnectionTestResult {
  if (error instanceof LlmError && error.status !== null) {
    return {
      ok: false,
      headline: `Connection failed (HTTP ${error.status})`,
      detail: scrubSecrets(error.message, secrets),
    };
  }
  if (error instanceof LlmError && error.code === "missing_key") {
    return { ok: false, headline: "No API key yet", detail: scrubSecrets(error.message, secrets) };
  }
  if (error instanceof LlmError && error.code === "network") {
    return {
      ok: false,
      headline: "Endpoint unreachable",
      detail: "Check the base URL and your network connection, then try again.",
    };
  }
  return {
    ok: false,
    headline: "Connection failed",
    detail: scrubSecrets(errorMessage(error), secrets),
  };
}
