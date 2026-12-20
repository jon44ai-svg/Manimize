import { DECISION_PRESETS, PROVIDER_PRESETS } from "@manimize/llm";
import { CUSTOM_PROVIDER_ID } from "./config";
import type { SettingsView } from "./types";

/**
 * Provider enable/disable rules (Open WebUI connections pattern): presets
 * plus custom toggle off in Settings and hide from the model selector; at
 * least one of each kind stays enabled. Persistence: settingsMapping.ts.
 */

export interface ProviderRow {
  readonly id: string;
  readonly name: string;
  readonly requiresKey: boolean;
  readonly enabled: boolean;
  readonly selected: boolean;
}

/** Toggle attempt outcome; `message` is set only when the guard refused. */
export interface ToggleOutcome {
  readonly disabledIds: readonly string[];
  readonly message: string | null;
}

/**
 * Toggle controller seam (controllerTypes is coordinator-owned, so panels
 * accept this optionally; useSettings provides it). Null = toggle applied.
 */
export interface ProviderToggleController {
  setProviderEnabled(id: string, enabled: boolean): string | null;
  setDecisionProviderEnabled(id: string, enabled: boolean): string | null;
}

const LAST_PROVIDER_MESSAGE = "At least one provider must stay enabled — enable another first.";

export function chatProviderIds(): readonly string[] {
  return [...PROVIDER_PRESETS.map((preset) => preset.id), CUSTOM_PROVIDER_ID];
}

export function decisionProviderIds(): readonly string[] {
  return [...DECISION_PRESETS.map((preset) => preset.id), CUSTOM_PROVIDER_ID];
}

export function disabledChatIds(settings: SettingsView): readonly string[] {
  return settings.disabledProviderIds ?? [];
}

export function disabledDecisionIds(settings: SettingsView): readonly string[] {
  return settings.disabledDecisionProviderIds ?? [];
}

/**
 * Backward-compatible normalize: unknown ids/duplicates drop, non-arrays
 * become empty, disabling everything re-enables keepEnabledId (else first).
 */
export function normalizeDisabledIds(
  raw: unknown,
  knownIds: readonly string[],
  keepEnabledId: string | null,
): readonly string[] {
  if (!Array.isArray(raw)) return [];
  const known = new Set(knownIds);
  const disabled = [...new Set(raw.filter((id): id is string => typeof id === "string"))].filter(
    (id) => known.has(id),
  );
  if (disabled.length < knownIds.length) return disabled;
  const keep = keepEnabledId !== null && known.has(keepEnabledId) ? keepEnabledId : knownIds[0];
  return disabled.filter((id) => id !== keep);
}

/** Apply an enable/disable toggle, refusing to disable the last enabled id. */
export function toggleDisabledId(
  disabledIds: readonly string[],
  knownIds: readonly string[],
  id: string,
  enabled: boolean,
): ToggleOutcome {
  if (!knownIds.includes(id)) return { disabledIds, message: null };
  if (enabled) return { disabledIds: disabledIds.filter((other) => other !== id), message: null };
  if (disabledIds.includes(id)) return { disabledIds, message: null };
  const enabledCount = knownIds.filter((known) => !disabledIds.includes(known)).length;
  if (enabledCount <= 1) return { disabledIds, message: LAST_PROVIDER_MESSAGE };
  return { disabledIds: [...disabledIds, id], message: null };
}

type PresetLike = Pick<ProviderRow, "id" | "name" | "requiresKey">;

function toRows(
  presets: readonly PresetLike[],
  custom: PresetLike,
  disabledIds: readonly string[],
  selectedId: string,
): readonly ProviderRow[] {
  const rows = presets.map((preset) => ({
    id: preset.id,
    name: preset.name,
    requiresKey: preset.requiresKey,
    enabled: !disabledIds.includes(preset.id),
    selected: preset.id === selectedId,
  }));
  return [
    ...rows,
    {
      id: CUSTOM_PROVIDER_ID,
      name: selectedId === CUSTOM_PROVIDER_ID ? custom.name : "Custom provider…",
      requiresKey: custom.requiresKey,
      enabled: !disabledIds.includes(CUSTOM_PROVIDER_ID),
      selected: selectedId === CUSTOM_PROVIDER_ID,
    },
  ];
}

export function chatProviderRows(settings: SettingsView): readonly ProviderRow[] {
  return toRows(
    PROVIDER_PRESETS,
    settings.provider,
    disabledChatIds(settings),
    settings.provider.id,
  );
}

export function decisionProviderRows(settings: SettingsView): readonly ProviderRow[] {
  const decision = settings.decisionProvider;
  return toRows(DECISION_PRESETS, decision, disabledDecisionIds(settings), decision.id);
}

/** Case-insensitive substring filter over row name + id; empty query keeps all. */
export function filterProviderRows(
  rows: readonly ProviderRow[],
  query: string,
): readonly ProviderRow[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return rows;
  return rows.filter(
    (row) => row.name.toLowerCase().includes(needle) || row.id.toLowerCase().includes(needle),
  );
}

export function filterModelNames(models: readonly string[], query: string): readonly string[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return models;
  return models.filter((model) => model.toLowerCase().includes(needle));
}

/** Unambiguous key state: exactly one of the three, never "set / not needed". */
export function keyStateLabel(requiresKey: boolean, hasKey: boolean): string {
  if (!requiresKey) return "No key needed";
  return hasKey ? "Key set ••••" : "No key";
}
