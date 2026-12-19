import { validateScene, type Scene } from "@manimize/ir";

/** Primitive readers shared by the normalize* boundary modules. */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asScene(value: unknown): Scene | null {
  if (!isRecord(value)) return null;
  const result = validateScene(value);
  return result.ok ? result.scene : null;
}
