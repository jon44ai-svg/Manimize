import { artifactFromScene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { defaultCustomProvider } from "./config";
import {
  duplicateMeta,
  loadConversationMeta,
  metaFor,
  parseConversationMeta,
  rateMessage,
  removeConversationMeta,
  renameConversation,
  saveConversationMeta,
  togglePinned,
  type MetaStorage,
} from "./conversationMeta";
import { displayTitle, searchConversations, sortConversations } from "./conversationSearch";
import {
  createConversationStore,
  isTemporaryMode,
  markConversationDiscarded,
  setTemporaryMode,
  shouldPersistConversation,
} from "./conversationStore";
import { makeMessage } from "./sessionMessages";
import { starterScene } from "./starterScene";
import type { ConversationSummary, ProjectSnapshot } from "./types";

const summaries: readonly ConversationSummary[] = [
  { id: "a", title: "Pendulum scene", updatedAt: "2026-12-19T10:00:00Z" },
  { id: "b", title: "Fourier series", updatedAt: "2026-12-19T12:00:00Z" },
  { id: "c", title: "New chat", updatedAt: "2026-12-19T11:00:00Z" },
];
const messageText = new Map([
  ["a", "Show a pendulum with damping"],
  ["b", "Explain harmonics"],
]);

describe("conversation meta ops", () => {
  it("pin toggles and pinned sort first regardless of recency", () => {
    const meta = togglePinned({}, "a");
    expect(metaFor(meta, "a").pinned).toBe(true);
    expect(sortConversations(summaries, meta).map((entry) => entry.id)).toEqual(["a", "b", "c"]);
    expect(metaFor(togglePinned(meta, "a"), "a").pinned).toBe(false);
  });
  it("rename overrides display title; blank rename clears it", () => {
    const meta = renameConversation({}, "b", "  Waves  ");
    expect(displayTitle({ id: "b", title: "Fourier series", updatedAt: "" }, meta)).toBe("Waves");
    const cleared = renameConversation(meta, "b", "   ");
    expect(displayTitle({ id: "b", title: "Fourier series", updatedAt: "" }, cleared)).toBe(
      "Fourier series",
    );
  });
  it("rating toggles off when repeated and switches sides", () => {
    let meta = rateMessage({}, "a", "m1", "up");
    expect(metaFor(meta, "a").ratings["m1"]).toBe("up");
    meta = rateMessage(meta, "a", "m1", "down");
    expect(metaFor(meta, "a").ratings["m1"]).toBe("down");
    meta = rateMessage(meta, "a", "m1", "down");
    expect(metaFor(meta, "a").ratings["m1"]).toBeUndefined();
  });
  it("duplicate meta copies title+ratings, starts unpinned", () => {
    let meta = togglePinned({}, "a");
    meta = rateMessage(meta, "a", "m1", "up");
    const copied = duplicateMeta(meta, "a", "a-copy", "Pendulum scene (copy)");
    expect(metaFor(copied, "a-copy")).toEqual({
      pinned: false,
      customTitle: "Pendulum scene (copy)",
      ratings: { m1: "up" },
    });
  });
  it("remove drops only that conversation's meta", () => {
    expect(
      Object.keys(removeConversationMeta(togglePinned(togglePinned({}, "a"), "b"), "a")),
    ).toEqual(["b"]);
  });
});
describe("search", () => {
  it("matches title and message text, all terms, case-insensitive", () => {
    expect(searchConversations(summaries, {}, "PENDULUM", messageText)).toHaveLength(1);
    expect(searchConversations(summaries, {}, "harmonics", messageText)[0]?.id).toBe("b");
    expect(searchConversations(summaries, {}, "pendulum damping", messageText)).toHaveLength(1);
    expect(searchConversations(summaries, {}, "pendulum harmonics", messageText)).toHaveLength(0);
    expect(searchConversations(summaries, {}, "  ", messageText)).toHaveLength(3);
  });
  it("matches custom titles too", () => {
    const meta = renameConversation({}, "c", "Secret project");
    expect(searchConversations(summaries, meta, "secret", messageText)[0]?.id).toBe("c");
  });
});
describe("meta persistence (backward compatible)", () => {
  it("round-trips through storage", () => {
    const backing = new Map<string, string>();
    const storage: MetaStorage = {
      getItem: (key) => backing.get(key) ?? null,
      setItem: (key, value) => backing.set(key, value),
    };
    saveConversationMeta(togglePinned({}, "a"), storage);
    expect(metaFor(loadConversationMeta(storage), "a").pinned).toBe(true);
  });

  it("old/garbage shapes degrade to empty meta", () => {
    expect(parseConversationMeta(null)).toEqual({});
    expect(parseConversationMeta({ version: 0 })).toEqual({});
    expect(parseConversationMeta("junk")).toEqual({});
    const partial = parseConversationMeta({
      byId: { a: { pinned: "yes", customTitle: 3, ratings: { m1: "up", m2: "meh" } } },
    });
    const expected = { pinned: false, customTitle: null, ratings: { m1: "up" } };
    expect(metaFor(partial, "a")).toEqual(expected);
  });
});

function snapshot(text: string): ProjectSnapshot {
  const scene = starterScene();
  return {
    version: 1,
    exportedAt: "2026-12-19T00:00:00Z",
    messages: [makeMessage("user", text)],
    scene,
    artifact: artifactFromScene(scene, { at: "2026-12-19T00:00:00Z" }),
    decisionLog: [],
    provider: defaultCustomProvider(),
    decisionProvider: null,
  };
}

describe("duplicate + temporary persistence gate", () => {
  it("mock store copy is loadable under the new id (shared map)", async () => {
    const store = createConversationStore(true);
    await store.save("dup-src", "2026-12-19T00:00:00Z", snapshot("pendulum"));
    const loaded = await createConversationStore(true).load("dup-src");
    expect(loaded?.snapshot.messages[0]?.text).toBe("pendulum");
    await store.save("dup-copy", "2026-12-19T01:00:00Z", loaded?.snapshot ?? snapshot("x"));
    const ids = (await store.loadAll()).map((entry) => entry.summary.id);
    expect(ids).toContain("dup-src");
    expect(ids).toContain("dup-copy");
  });

  it("temporary mode and discarded ids block persistence", () => {
    setTemporaryMode(true);
    expect(isTemporaryMode()).toBe(true);
    expect(shouldPersistConversation("temp-1")).toBe(false);
    setTemporaryMode(false);
    expect(shouldPersistConversation("temp-1")).toBe(true);
    markConversationDiscarded("temp-1");
    expect(shouldPersistConversation("temp-1")).toBe(false);
    expect(shouldPersistConversation("other")).toBe(true);
  });
});
