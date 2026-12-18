import { describe, expect, it } from "vitest";
import { SnapshotHistory } from "./history.js";
import { createMemoryProjectStore, createProjectStore } from "./projects.js";
import { projectFixture, sceneFixture } from "./test-fixtures.js";
import { exportProject, importProject } from "./transfer.js";
import type { SceneSnapshot } from "./types.js";

function titleOf(snapshot: SceneSnapshot | null): string | null {
  return snapshot === null ? null : snapshot.scene.title;
}

describe("projectStore (in-memory fallback)", () => {
  it("does CRUD and lists most recently updated first", async () => {
    const store = createProjectStore(null);
    const older = projectFixture();
    const newer = { ...projectFixture(), id: "project-2", updatedAt: "2026-12-19T02:00:00.000Z" };
    await store.save(older);
    await store.save(newer);
    expect((await store.list()).map((p) => p.id)).toEqual(["project-2", "project-1"]);
    expect(await store.get("project-1")).toEqual(older);
    expect(await store.get("missing")).toBeNull();
    await store.delete("project-1");
    expect(await store.get("project-1")).toBeNull();
    expect((await store.list()).map((p) => p.id)).toEqual(["project-2"]);
  });

  it("isolates stored projects from caller mutation", async () => {
    const store = createMemoryProjectStore();
    const project = projectFixture();
    await store.save(project);
    const loaded = await store.get(project.id);
    expect(loaded).toEqual(project);
    expect(loaded).not.toBe(project);
  });
});

describe("export / import", () => {
  it("round-trips a project through the versioned envelope", () => {
    const project = projectFixture();
    const json = exportProject(project);
    expect(JSON.parse(json).format).toBe("manimize.project");
    expect(JSON.parse(json).version).toBe(1);
    expect(importProject(json)).toEqual(project);
  });

  it("never exports key material, even if attached at runtime", () => {
    const project = projectFixture();
    Object.assign(project, { apiKey: "sk-secret", rememberedKeys: { openai: "sk-secret" } });
    const json = exportProject(project);
    expect(json).not.toContain("sk-secret");
    expect(json).not.toContain("apiKey");
  });

  it("strips key-like fields smuggled into an imported file", () => {
    const envelope = JSON.parse(exportProject(projectFixture()));
    envelope.project.apiKey = "sk-smuggled";
    envelope.project.messages[0].apiKey = "sk-smuggled";
    const imported = importProject(JSON.stringify(envelope));
    expect(JSON.stringify(imported)).not.toContain("sk-smuggled");
    expect(imported).toEqual(projectFixture());
  });

  it("rejects a bad scene, wrong format, and non-JSON", () => {
    const envelope = JSON.parse(exportProject(projectFixture()));
    envelope.project.scene = { version: 99, id: "x" };
    expect(() => importProject(JSON.stringify(envelope))).toThrow(/invalid scene/);
    expect(() => importProject(JSON.stringify({ format: "other", version: 1 }))).toThrow(
      /expected format/,
    );
    expect(() => importProject("not json")).toThrow(/not valid JSON/);
  });
});

describe("SnapshotHistory", () => {
  it("undoes and redoes through pushed scenes", async () => {
    const history = new SnapshotHistory();
    expect(history.current()).toBeNull();
    const first = await history.push(sceneFixture("One"));
    const second = await history.push(sceneFixture("Two"));
    expect(first.hash).not.toBe(second.hash);
    expect(titleOf(history.current())).toBe("Two");
    expect(history.canUndo).toBe(true);
    expect(titleOf(history.undo())).toBe("One");
    expect(history.canRedo).toBe(true);
    expect(titleOf(history.redo())).toBe("Two");
    expect(history.canRedo).toBe(false);
  });

  it("dedupes the current scene and truncates the redo branch on push", async () => {
    const history = new SnapshotHistory();
    await history.push(sceneFixture("One"));
    await history.push(sceneFixture("One"));
    expect(history.snapshots()).toHaveLength(1);
    await history.push(sceneFixture("Two"));
    history.undo();
    await history.push(sceneFixture("Three"));
    expect(history.snapshots().map((s) => s.scene.title)).toEqual(["One", "Three"]);
    expect(history.canRedo).toBe(false);
  });

  it("seeds from persisted snapshots and caps retained entries", async () => {
    const seed = new SnapshotHistory(2);
    await seed.push(sceneFixture("One"));
    await seed.push(sceneFixture("Two"));
    await seed.push(sceneFixture("Three"));
    expect(seed.snapshots().map((s) => s.scene.title)).toEqual(["Two", "Three"]);
    const restored = SnapshotHistory.fromSnapshots(seed.snapshots());
    expect(titleOf(restored.current())).toBe("Three");
    expect(titleOf(restored.undo())).toBe("Two");
  });
});
