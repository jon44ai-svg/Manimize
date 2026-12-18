import { asString, isRecord } from "./normalize";

/** Human message from an unknown thrown value; never echoes secrets. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) return error.message;
  if (typeof error === "string" && error.length > 0) return error;
  if (isRecord(error)) {
    const message = asString(error["message"]);
    if (message !== null) return message;
  }
  return "Generation failed for an unknown reason.";
}

export function rawTextOf(error: unknown): string | null {
  if (!isRecord(error)) return null;
  return asString(error["rawText"]) ?? asString(error["raw"]);
}

/** Belt-and-braces: strip the current keys out of anything we display. */
export function scrubSecrets(text: string, secrets: readonly (string | null)[]): string {
  let scrubbed = text;
  for (const secret of secrets) {
    if (secret !== null && secret.length >= 4) {
      scrubbed = scrubbed.split(secret).join("•••");
    }
  }
  return scrubbed;
}
