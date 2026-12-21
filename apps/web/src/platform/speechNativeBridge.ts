import type { TauriInternals } from "./detect";

/**
 * Shared IPC helpers for the Android native speech adapters
 * (speechNative.ts TTS, speechNativeRecognition.ts dictation).
 * Results are validated from `unknown`; Rust/Kotlin rejections are
 * plain category strings, normalized to Error here.
 */

export interface NativeSpeechCapabilities {
  readonly ttsAvailable: boolean;
  readonly recognitionAvailable: boolean;
  readonly detail: string | null;
}

export function isSpeechRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

export async function invokeSpeechCommand(
  internals: TauriInternals,
  command: string,
  args: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  try {
    return await internals.invoke(command, args);
  } catch (error) {
    throw new Error(typeof error === "string" ? error : `${command} failed`, { cause: error });
  }
}

export async function nativeSpeechCapabilities(
  internals: TauriInternals,
): Promise<NativeSpeechCapabilities> {
  const result = await invokeSpeechCommand(internals, "speech_capabilities", {});
  if (!isSpeechRecord(result)) throw new Error("speech_capabilities returned a malformed result");
  return {
    ttsAvailable: result["ttsAvailable"] === true,
    recognitionAvailable: result["recognitionAvailable"] === true,
    detail: typeof result["detail"] === "string" ? result["detail"] : null,
  };
}
