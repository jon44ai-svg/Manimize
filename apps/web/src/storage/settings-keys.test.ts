import { STORAGE_KEYS } from "@manimize/llm";
import { describe, expect, it } from "vitest";
import { createKeyStore, decisionKeyId } from "./keys.js";
import { loadSettings, saveSettings } from "./settings.js";
import { FakeStorage, providerFixture, settingsFixture } from "./test-fixtures.js";

describe("settings", () => {
  it("round-trips through the injected backend under the contract keys", () => {
    const backend = new FakeStorage();
    saveSettings(settingsFixture, backend);
    expect(backend.getItem(STORAGE_KEYS.providers)).not.toBeNull();
    expect(backend.getItem(STORAGE_KEYS.decisionProvider)).not.toBeNull();
    expect(loadSettings(backend)).toEqual(settingsFixture);
  });

  it("defaults when nothing is stored or data is corrupt", () => {
    const backend = new FakeStorage();
    expect(loadSettings(backend)).toEqual({
      customUserPrompt: "",
      providers: [],
      selectedProviderId: null,
      decisionProvider: null,
      decisionEnabled: false,
    });
    backend.setItem(STORAGE_KEYS.providers, "{not json");
    backend.setItem(STORAGE_KEYS.decisionProvider, JSON.stringify({ decisionEnabled: "yes" }));
    expect(loadSettings(backend).providers).toEqual([]);
    expect(loadSettings(backend).decisionEnabled).toBe(false);
  });

  it("drops a selection whose provider no longer exists", () => {
    const backend = new FakeStorage();
    saveSettings({ ...settingsFixture, selectedProviderId: "ghost" }, backend);
    expect(loadSettings(backend).selectedProviderId).toBeNull();
  });

  it("strips key-like fields smuggled into a stored provider config", () => {
    const backend = new FakeStorage();
    backend.setItem(
      STORAGE_KEYS.providers,
      JSON.stringify({
        providers: [{ ...providerFixture, apiKey: "sk-secret" }],
        selectedProviderId: "openai",
      }),
    );
    const loaded = loadSettings(backend);
    expect(loaded.providers).toEqual([providerFixture]);
    expect(JSON.stringify(loaded)).not.toContain("sk-secret");
  });
});

describe("keyStore", () => {
  it("keeps session keys out of persistent storage by default", () => {
    const session = new FakeStorage();
    const local = new FakeStorage();
    const store = createKeyStore(session, local);
    store.setKey("openai", "sk-session", false);
    expect(store.getKey("openai")).toBe("sk-session");
    expect(store.hasKey("openai")).toBe(true);
    expect(session.dump()).toContain("sk-session");
    expect(local.dump()).not.toContain("sk-session");
  });

  it("persists remembered keys in local storage only", () => {
    const session = new FakeStorage();
    const local = new FakeStorage();
    const store = createKeyStore(session, local);
    store.setKey("openai", "sk-remembered", true);
    expect(local.dump()).toContain("sk-remembered");
    expect(session.dump()).not.toContain("sk-remembered");
    // A fresh store over the same backends (new browser session) finds it.
    expect(createKeyStore(new FakeStorage(), local).getKey("openai")).toBe("sk-remembered");
  });

  it("moves a key when remember toggles, and clearKey removes it everywhere", () => {
    const session = new FakeStorage();
    const local = new FakeStorage();
    const store = createKeyStore(session, local);
    store.setKey("openai", "sk-1", true);
    store.setKey("openai", "sk-1", false);
    expect(local.dump()).not.toContain("sk-1");
    expect(session.dump()).toContain("sk-1");
    store.clearKey("openai");
    expect(store.getKey("openai")).toBeNull();
    expect(store.hasKey("openai")).toBe(false);
    expect(session.dump()).not.toContain("sk-1");
  });

  it("namespaces the decision key and treats an empty key as clear", () => {
    const session = new FakeStorage();
    const local = new FakeStorage();
    const store = createKeyStore(session, local);
    store.setKey(decisionKeyId("jev"), "jev-secret", true);
    store.setKey("jev", "provider-secret", true);
    expect(store.getKey("decision:jev")).toBe("jev-secret");
    expect(store.getKey("jev")).toBe("provider-secret");
    store.setKey("jev", "", true);
    expect(store.hasKey("jev")).toBe(false);
    expect(store.hasKey("decision:jev")).toBe(true);
  });
});
