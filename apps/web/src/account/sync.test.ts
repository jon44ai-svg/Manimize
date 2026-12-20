import { describe, expect, it } from "vitest";
import { createMemoryProjectStore } from "../storage/memory-store";
import type { ChatProject, StoredMessage } from "../storage/types";
import { assertNoKeyMaterial, checkedOutgoingRecord, projectToArtifact } from "./artifacts";
import { createMockBackend, demoSession } from "./mockBackend";
import { syncArtifacts, type SyncDeps } from "./sync";

const SECRET = "sk-live-SECRET-BYOK-KEY-12345";

function project(id: string, updatedAt: string, title = id): ChatProject {
  return {
    id,
    title,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt,
    messages: [
      {
        id: `${id}-m1`,
        role: "user",
        content: "draw a pendulum",
        at: updatedAt,
        usage: null,
        scene: null,
        python: null,
        turn: null,
      },
    ],
    scene: null,
    artifact: null,
    snapshots: [],
    decisionLog: [],
    sliderValues: {},
  };
}

type TestDeps = Omit<SyncDeps, "backend"> & {
  backend: ReturnType<typeof createMockBackend>;
};

function deps(overrides: Partial<TestDeps> = {}): TestDeps {
  return {
    backend: createMockBackend(),
    projects: createMemoryProjectStore(),
    loadTombstones: () => ({}),
    clearTombstone: () => undefined,
    ...overrides,
  };
}

describe("artifact sync (mock backend)", () => {
  it("pushes local projects, then pulls them into an empty device", async () => {
    const first = deps();
    await first.projects.save(project("a", "2026-12-19T01:00:00.000Z"));
    const report = await syncArtifacts(first, demoSession());
    expect(report).toMatchObject({ pushed: 1, pulled: 0 });

    const second = deps({ backend: first.backend });
    const pullReport = await syncArtifacts(second, demoSession());
    expect(pullReport).toMatchObject({ pushed: 0, pulled: 1 });
    expect((await second.projects.get("a"))?.title).toBe("a");
  });

  it("last-write-wins: newer remote replaces older local and vice versa", async () => {
    const local = deps();
    await local.projects.save(project("a", "2026-12-19T01:00:00.000Z", "old"));
    await local.backend.pushArtifacts(demoSession(), [
      projectToArtifact(project("a", "2026-12-19T02:00:00.000Z", "newer-remote")),
    ]);
    await syncArtifacts(local, demoSession());
    expect((await local.projects.get("a"))?.title).toBe("newer-remote");

    await local.projects.save(project("a", "2026-12-19T03:00:00.000Z", "newest-local"));
    const report = await syncArtifacts(local, demoSession());
    expect(report.pushed).toBe(1);
    expect(local.backend.remoteRows()[0]?.payload?.title).toBe("newest-local");
  });

  it("tombstones propagate deletions both ways", async () => {
    const local = deps({ loadTombstones: () => ({ a: "2026-12-19T02:00:00.000Z" }) });
    await local.backend.pushArtifacts(demoSession(), [
      projectToArtifact(project("a", "2026-12-19T01:00:00.000Z")),
    ]);
    const report = await syncArtifacts(local, demoSession());
    expect(report.pushed).toBe(1);
    expect(local.backend.remoteRows()[0]?.deletedAt).toBe("2026-12-19T02:00:00.000Z");

    const other = deps({ backend: local.backend });
    await other.projects.save(project("a", "2026-12-19T01:00:00.000Z"));
    const pullReport = await syncArtifacts(other, demoSession());
    expect(pullReport.deletedLocally).toBe(1);
    expect(await other.projects.get("a")).toBeNull();
  });
});

describe("BYOK keys never sync", () => {
  it("allowlist payload drops polluted key fields from a project object", () => {
    const message: StoredMessage = {
      id: "m1",
      role: "user",
      content: "hi",
      at: "2026-12-19T01:00:00.000Z",
    };
    const polluted = Object.assign(project("a", "2026-12-19T01:00:00.000Z"), {
      apiKey: SECRET,
      rememberedKeys: { openai: SECRET },
      messages: [Object.assign(message, { api_key: SECRET })],
    });
    const record = checkedOutgoingRecord({
      artifactId: "a",
      kind: "project",
      updatedAt: "2026-12-19T01:00:00.000Z",
      deletedAt: null,
      payload: polluted,
    });
    expect(JSON.stringify(record)).not.toContain(SECRET);
    expect(JSON.stringify(record)).not.toContain("apiKey");
  });

  it("forbidden-field scan throws on nested key material", () => {
    expect(() => assertNoKeyMaterial({ scene: { meta: { api_key: SECRET } } })).toThrow(
      /never sync/,
    );
    expect(() => assertNoKeyMaterial({ title: "fine", sliderValues: { a: 1 } })).not.toThrow();
  });

  it("synced payloads contain no key material end-to-end", async () => {
    const local = deps();
    await local.projects.save(project("a", "2026-12-19T01:00:00.000Z"));
    await syncArtifacts(local, demoSession());
    const wire = JSON.stringify(local.backend.remoteRows());
    expect(wire).not.toContain(SECRET);
    expect(wire.toLowerCase()).not.toContain("apikey");
    expect(wire.toLowerCase()).not.toContain("access_token");
  });
});
