import { describe, expect, it } from "vitest";
import {
  chatProviderIds,
  chatProviderRows,
  decisionProviderRows,
  filterModelNames,
  filterProviderRows,
  keyStateLabel,
  normalizeDisabledIds,
  toggleDisabledId,
} from "./providerVisibility";
import {
  loadDisabledProviders,
  parseDisabledProviders,
  saveDisabledProviders,
  toSettingsView,
  type SettingsStorageLike,
} from "./settingsMapping";
import { withDecisionProviderEnabled, withProviderEnabled } from "./providerToggleTransitions";
import { initialSettings, withEditedProvider, withSelectedProvider } from "./settingsTransitions";

function memoryBackend(): SettingsStorageLike & { readonly store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe("normalizeDisabledIds (backward compatible)", () => {
  it("treats missing/garbage records as all enabled", () => {
    expect(normalizeDisabledIds(undefined, chatProviderIds(), null)).toEqual([]);
    expect(normalizeDisabledIds("openai", chatProviderIds(), null)).toEqual([]);
    expect(parseDisabledProviders(null)).toEqual({ chat: [], decision: [] });
    expect(parseDisabledProviders("{not json")).toEqual({ chat: [], decision: [] });
    expect(parseDisabledProviders('{"chat":"openai"}')).toEqual({ chat: [], decision: [] });
  });

  it("drops unknown ids and duplicates", () => {
    const raw = ["openai", "ghost", "openai", 7];
    expect(normalizeDisabledIds(raw, chatProviderIds(), null)).toEqual(["openai"]);
  });

  it("never disables everything: re-enables the kept id", () => {
    const all = [...chatProviderIds()];
    const normalized = normalizeDisabledIds(all, chatProviderIds(), "groq");
    expect(normalized).not.toContain("groq");
    expect(normalized).toHaveLength(all.length - 1);
  });
});

describe("toggle guard", () => {
  it("refuses to disable the last enabled provider", () => {
    const known = chatProviderIds();
    const disabled = known.filter((id) => id !== "openai");
    const outcome = toggleDisabledId(disabled, known, "openai", false);
    expect(outcome.message).toContain("At least one provider");
    expect(outcome.disabledIds).toEqual(disabled);
  });

  it("enabling always applies and is idempotent", () => {
    const known = chatProviderIds();
    expect(toggleDisabledId(["openai"], known, "openai", true).disabledIds).toEqual([]);
    expect(toggleDisabledId([], known, "openai", true).message).toBeNull();
    expect(toggleDisabledId(["openai"], known, "openai", false).disabledIds).toEqual(["openai"]);
  });
});

describe("settings transitions", () => {
  it("disabling the selected provider moves selection to an enabled one", () => {
    const settings = initialSettings(null);
    const selectedId = settings.provider.id;
    const outcome = withProviderEnabled(settings, selectedId, false);
    expect(outcome.message).toBeNull();
    expect(outcome.settings.provider.id).not.toBe(selectedId);
    expect(outcome.settings.disabledProviderIds).toContain(selectedId);
    const rows = chatProviderRows(outcome.settings);
    expect(rows.find((row) => row.id === selectedId)?.enabled).toBe(false);
    expect(rows.filter((row) => row.enabled).length).toBeGreaterThan(0);
  });

  it("disabled providers cannot be selected; editing re-enables custom", () => {
    const settings = { ...initialSettings(null), disabledProviderIds: ["groq", "custom"] };
    expect(withSelectedProvider(settings, "groq").provider.id).toBe(settings.provider.id);
    const edited = withEditedProvider(settings, { baseUrl: "http://localhost:9/v1" });
    expect(edited.provider.id).toBe("custom");
    expect(edited.disabledProviderIds).toEqual(["groq"]);
  });

  it("decision providers toggle with the same guard", () => {
    const settings = initialSettings(null);
    const rows = decisionProviderRows(settings);
    let current = settings;
    for (const row of rows.slice(0, -1)) {
      const outcome = withDecisionProviderEnabled(current, row.id, false);
      expect(outcome.message).toBeNull();
      current = outcome.settings;
    }
    const last = rows[rows.length - 1];
    if (last === undefined) throw new Error("expected decision rows");
    const refused = withDecisionProviderEnabled(current, last.id, false);
    expect(refused.message).toContain("At least one provider");
    expect(refused.settings).toBe(current);
  });
});

describe("persistence round trip", () => {
  it("saves and reloads disabled ids; absent record means all enabled", () => {
    const backend = memoryBackend();
    expect(loadDisabledProviders(backend)).toEqual({ chat: [], decision: [] });
    const record = { chat: ["groq", "xai"], decision: ["typesafe-jev"] };
    saveDisabledProviders(record, backend);
    expect(loadDisabledProviders(backend)).toEqual(record);
  });

  it("toSettingsView keeps the stored selection enabled", () => {
    const settings = initialSettings(null);
    const view = toSettingsView(
      {
        customUserPrompt: "",
        providers: [settings.provider],
        selectedProviderId: settings.provider.id,
        decisionProvider: settings.decisionProvider,
        decisionEnabled: false,
      },
      { chat: [...chatProviderIds()], decision: [] },
    );
    expect(view?.disabledProviderIds).not.toContain(settings.provider.id);
  });
});

describe("filter + key state", () => {
  it("filters rows by name or id, case-insensitively", () => {
    const rows = chatProviderRows(initialSettings(null));
    expect(filterProviderRows(rows, "  ")).toHaveLength(rows.length);
    expect(filterProviderRows(rows, "OPEN").map((row) => row.id)).toContain("openrouter");
    expect(filterProviderRows(rows, "zzz-no-match")).toEqual([]);
    expect(filterModelNames(["gpt-x", "claude-y"], "GPT")).toEqual(["gpt-x"]);
  });

  it("key state is exactly one unambiguous label", () => {
    expect(keyStateLabel(true, true)).toBe("Key set ••••");
    expect(keyStateLabel(true, false)).toBe("No key");
    expect(keyStateLabel(false, false)).toBe("No key needed");
    expect(keyStateLabel(false, true)).toBe("No key needed");
  });
});
