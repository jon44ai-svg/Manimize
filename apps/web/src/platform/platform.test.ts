import { describe, expect, it, vi } from "vitest";
import { detectTauri } from "./detect.js";
import { createPlatformFetch } from "./platform-fetch.js";
import { createKeychainStore } from "./tauri-bridge.js";

interface RecordedCall {
  readonly command: string;
  readonly args: Readonly<Record<string, unknown>>;
}

function fakeTauriRoot(reply: (call: RecordedCall) => unknown): {
  readonly root: unknown;
  readonly calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const root = {
    __TAURI_INTERNALS__: {
      invoke: (command: string, args: Readonly<Record<string, unknown>>) => {
        const call = { command, args };
        calls.push(call);
        return Promise.resolve(reply(call));
      },
    },
  };
  return { root, calls };
}

describe("detectTauri", () => {
  it("finds a well-formed bridge and rejects lookalikes", () => {
    const { root } = fakeTauriRoot(() => null);
    expect(detectTauri(root)).not.toBeNull();
    expect(detectTauri(null)).toBeNull();
    expect(detectTauri({})).toBeNull();
    expect(detectTauri({ __TAURI_INTERNALS__: {} })).toBeNull();
    expect(detectTauri({ __TAURI_INTERNALS__: { invoke: "nope" } })).toBeNull();
    expect(detectTauri("window")).toBeNull();
  });
});

describe("platformFetch", () => {
  it("delegates to web fetch untouched outside Tauri", async () => {
    const webFetch = vi.fn(() => Promise.resolve(new Response("web", { status: 201 })));
    const fetchFn = createPlatformFetch(null, webFetch);
    const init: RequestInit = { method: "POST", body: "{}" };
    const response = await fetchFn("https://api.example.com/v1", init);
    expect(response.status).toBe(201);
    expect(await response.text()).toBe("web");
    expect(webFetch).toHaveBeenCalledWith("https://api.example.com/v1", init);
  });

  it("routes through Rust http_request in Tauri and rebuilds a Response", async () => {
    const { root, calls } = fakeTauriRoot(() => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: '{"ok":true}',
    }));
    const webFetch = vi.fn(() => Promise.reject(new Error("must not be called")));
    const fetchFn = createPlatformFetch(detectTauri(root), webFetch);
    const response = await fetchFn("https://api.example.com/v1/chat", {
      method: "POST",
      headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
      body: '{"model":"m"}',
    });
    expect(webFetch).not.toHaveBeenCalled();
    expect(calls).toEqual([
      {
        command: "http_request",
        args: {
          method: "POST",
          url: "https://api.example.com/v1/chat",
          headers: { authorization: "Bearer test", "content-type": "application/json" },
          body: '{"model":"m"}',
          timeoutMs: null,
        },
      },
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual({ ok: true });
  });

  it("rejects malformed IPC replies and non-string bodies", async () => {
    const { root } = fakeTauriRoot(() => ({ status: "200", headers: {}, body: "" }));
    const fetchFn = createPlatformFetch(detectTauri(root), () =>
      Promise.reject(new Error("must not be called")),
    );
    await expect(fetchFn("https://api.example.com", {})).rejects.toThrow(/malformed/);
    await expect(
      fetchFn("https://api.example.com", { method: "POST", body: new Blob(["x"]) }),
    ).rejects.toThrow(/string request bodies/);
  });

  it("honours an already-aborted signal without invoking Rust", async () => {
    const { root, calls } = fakeTauriRoot(() => ({ status: 200, headers: {}, body: "" }));
    const fetchFn = createPlatformFetch(detectTauri(root), () =>
      Promise.reject(new Error("must not be called")),
    );
    const controller = new AbortController();
    controller.abort();
    await expect(fetchFn("https://api.example.com", { signal: controller.signal })).rejects.toThrow(
      /abort/i,
    );
    expect(calls).toEqual([]);
  });
});

describe("keychainStore", () => {
  it("is a flagged no-op on web", async () => {
    const store = createKeychainStore(null);
    expect(store.available).toBe(false);
    await expect(store.get("svc", "acct")).resolves.toBeNull();
    await expect(store.set("svc", "acct", "secret")).resolves.toBeUndefined();
    await expect(store.delete("svc", "acct")).resolves.toBeUndefined();
  });

  it("invokes the Rust keychain commands in Tauri", async () => {
    const { root, calls } = fakeTauriRoot((call) =>
      call.command === "keychain_get" ? "stored-secret" : null,
    );
    const store = createKeychainStore(detectTauri(root));
    expect(store.available).toBe(true);
    await expect(store.get("svc", "openai")).resolves.toBe("stored-secret");
    await store.set("svc", "openai", "new-secret");
    await store.delete("svc", "openai");
    expect(calls.map((call) => call.command)).toEqual([
      "keychain_get",
      "keychain_set",
      "keychain_delete",
    ]);
    expect(calls[1]?.args).toEqual({ service: "svc", account: "openai", secret: "new-secret" });
  });

  it("normalizes Rust string rejections to Errors", async () => {
    const root = {
      __TAURI_INTERNALS__: { invoke: () => Promise.reject("keychain get failed") },
    };
    const store = createKeychainStore(detectTauri(root));
    await expect(store.get("svc", "acct")).rejects.toThrowError(new Error("keychain get failed"));
  });

  it("maps a missing entry to null and rejects malformed replies", async () => {
    const missing = createKeychainStore(detectTauri(fakeTauriRoot(() => null).root));
    await expect(missing.get("svc", "acct")).resolves.toBeNull();
    const malformed = createKeychainStore(detectTauri(fakeTauriRoot(() => 42).root));
    await expect(malformed.get("svc", "acct")).rejects.toThrow(/malformed/);
  });
});
