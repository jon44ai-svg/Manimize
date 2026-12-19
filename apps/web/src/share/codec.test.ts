import { hashScene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { starterScene } from "../chat/starterScene";
import { bytesToBase64Url } from "./bytes";
import { decodeSharePayload, encodeSceneShare } from "./codec";
import { SHARE_MAX_PAYLOAD_CHARS } from "./config";
import { buildShareLink, sharePayloadFromHash, shareUrlForPayload } from "./link";

async function encodedPayload(): Promise<string> {
  const encoded = await encodeSceneShare(starterScene());
  if (!encoded.ok) throw new Error("starter scene should encode");
  return encoded.payload;
}

function rawPayload(envelope: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(envelope));
  return `v1r${bytesToBase64Url(bytes)}`;
}

describe("share codec", () => {
  it("round-trips a scene with identical hash", async () => {
    const scene = starterScene();
    const decoded = await decodeSharePayload(await encodedPayload());
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.scene).toEqual(scene);
      expect(await hashScene(decoded.scene)).toBe(await hashScene(scene));
    }
  });

  it("payload contains no key-like fields", async () => {
    const payload = await encodedPayload();
    const decoded = await decodeSharePayload(payload);
    expect(decoded.ok).toBe(true);
    const serialized = JSON.stringify(decoded.ok ? decoded.scene : null).toLowerCase();
    for (const forbidden of ["apikey", "api_key", "authorization", "password", "secret"]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("rejects a tampered payload", async () => {
    const payload = await encodedPayload();
    const flipped = `${payload.slice(0, -4)}AAAA`;
    const decoded = await decodeSharePayload(flipped);
    expect(decoded.ok).toBe(false);
  });

  it("rejects garbage and wrong versions", async () => {
    expect((await decodeSharePayload("not-a-payload")).ok).toBe(false);
    const payload = await encodedPayload();
    const wrongVersion = `v99${payload.slice(2)}`;
    const decoded = await decodeSharePayload(wrongVersion);
    expect(decoded).toMatchObject({ ok: false, reason: "bad-version" });
  });

  it("rejects oversized payloads before decoding", async () => {
    const decoded = await decodeSharePayload(`v1g${"A".repeat(SHARE_MAX_PAYLOAD_CHARS)}`);
    expect(decoded).toMatchObject({ ok: false, reason: "too-large" });
  });

  it("rejects envelopes with extra or credential fields", async () => {
    const scene = starterScene();
    const extra = rawPayload({ v: 1, kind: "manimize.scene", scene, apiKey: "sk-test" });
    expect((await decodeSharePayload(extra)).ok).toBe(false);
    const smuggled = rawPayload({
      v: 1,
      kind: "manimize.scene",
      scene: { ...scene, nodes: [{ ...scene.nodes[0], token: "x" }] },
    });
    expect((await decodeSharePayload(smuggled)).ok).toBe(false);
  });

  it("rejects a schema-invalid scene", async () => {
    const decoded = await decodeSharePayload(
      rawPayload({ v: 1, kind: "manimize.scene", scene: { version: 1, id: "x" } }),
    );
    expect(decoded).toMatchObject({ ok: false, reason: "invalid-scene" });
  });

  it("decodes the raw (uncompressed) marker", async () => {
    const scene = starterScene();
    const decoded = await decodeSharePayload(rawPayload({ v: 1, kind: "manimize.scene", scene }));
    expect(decoded.ok).toBe(true);
    if (decoded.ok) expect(decoded.scene.title).toBe(scene.title);
  });
});

describe("share link", () => {
  it("builds a hash link under the base path and parses it back", async () => {
    const link = await buildShareLink(starterScene(), {
      origin: "https://jon44ai-svg.github.io",
      basePath: "/Manimize/",
    });
    expect(link.ok).toBe(true);
    if (!link.ok) return;
    expect(link.url.startsWith("https://jon44ai-svg.github.io/Manimize/chat#/s/v1")).toBe(true);
    const payload = sharePayloadFromHash(new URL(link.url).hash);
    expect(payload).not.toBeNull();
    const decoded = await decodeSharePayload(payload ?? "");
    expect(decoded.ok).toBe(true);
  });

  it("shareUrlForPayload tolerates a base without trailing slash", () => {
    expect(shareUrlForPayload("v1rAA", { origin: "http://x.test", basePath: "/Manimize" })).toBe(
      "http://x.test/Manimize/chat#/s/v1rAA",
    );
    expect(sharePayloadFromHash("#/other")).toBeNull();
    expect(sharePayloadFromHash("")).toBeNull();
  });
});
