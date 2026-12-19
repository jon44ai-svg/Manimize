import { describe, expect, it } from "vitest";
import { createMemoryBackend } from "../storage/backends";
import { createAccountStores, validateSupabaseConfig } from "./stores";
import type { AccountSession } from "./types";

const CONFIG = { url: "https://demo.supabase.co", anonKey: "anon-public-key" };
const session: AccountSession = {
  accessToken: "access-1",
  refreshToken: "refresh-1",
  expiresAtMs: 1_703_600_000_000,
  userId: "user-1",
  email: "jo@example.com",
};

describe("config seam + local stores", () => {
  it("validates URL/anon key and round-trips config, session, tombstones", () => {
    expect(validateSupabaseConfig("not a url", "k")).toHaveProperty("error");
    expect(validateSupabaseConfig("http://demo.supabase.co", "k")).toHaveProperty("error");
    expect(validateSupabaseConfig("https://demo.supabase.co/", " k ")).toEqual({
      config: { url: "https://demo.supabase.co", anonKey: "k" },
    });

    const stores = createAccountStores(createMemoryBackend());
    expect(stores.loadConfig()).toBeNull();
    stores.saveConfig(CONFIG);
    stores.saveSession(session);
    stores.recordTombstone("a", "2026-12-19T02:00:00.000Z");
    expect(stores.loadConfig()).toEqual(CONFIG);
    expect(stores.loadSession()).toEqual(session);
    expect(stores.loadTombstones()).toEqual({ a: "2026-12-19T02:00:00.000Z" });
    stores.clearTombstone("a");
    expect(stores.loadTombstones()).toEqual({});
  });
});
