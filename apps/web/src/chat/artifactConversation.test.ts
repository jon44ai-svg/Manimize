import { artifactFromScene } from "@manimize/ir";
import { describe, expect, it } from "vitest";
import { parseProject } from "../storage/parse";
import { loadSettings, saveSettings } from "../storage/settings";
import {
  FakeStorage,
  projectFixture,
  sceneFixture,
  settingsFixture,
} from "../storage/test-fixtures";
import { normalizeOutcome } from "./normalize";
import { normalizeProject } from "./normalizeStorage";
import { starterScene } from "./starterScene";

describe("conversation artifact migration", () => {
  it("normalizeProject migrates a scene-only export to a one-diagram artifact", () => {
    const scene = starterScene();
    const snapshot = normalizeProject({
      exportedAt: "2026-12-19T00:00:00.000Z",
      messages: [],
      scene,
      decisionLog: [],
    });
    expect(snapshot).not.toBeNull();
    expect(snapshot?.artifact.blocks).toHaveLength(1);
    expect(snapshot?.artifact.blocks[0]?.kind).toBe("diagram");
    expect(snapshot?.artifact.title).toBe(scene.title);
  });

  it("normalizeProject keeps a stored multi-diagram artifact", () => {
    const scene = starterScene();
    const artifact = {
      ...artifactFromScene(scene, { at: "2026-12-19T00:00:00.000Z" }),
      blocks: [
        { kind: "text", id: "intro", markdown: "Hello" },
        { kind: "diagram", id: "main", scene },
      ],
    };
    const snapshot = normalizeProject({ messages: [], scene, artifact, decisionLog: [] });
    expect(snapshot?.artifact.blocks.map((block) => block.id)).toEqual(["intro", "main"]);
  });

  it("parseProject migrates older records and rejects invalid artifacts", () => {
    const project = projectFixture();
    const { artifact: _dropped, ...legacy } = project;
    const parsed = parseProject(legacy);
    expect(parsed?.artifact?.blocks).toHaveLength(1);
    expect(parsed?.artifact?.title).toBe(project.scene?.title);
    expect(parseProject({ ...project, artifact: { bogus: true } })).toBeNull();
    expect(parseProject(project)?.artifact?.id).toBe(project.artifact?.id);
  });

  it("normalizeOutcome carries artifact kinds and artifact payload", () => {
    const scene = sceneFixture("Pendulum");
    const artifact = artifactFromScene(scene, { at: "2026-12-19T00:00:00.000Z" });
    const outcome = normalizeOutcome({ kind: "artifact-patch", scene, artifact, text: "done" });
    expect(outcome.kind).toBe("artifact-patch");
    expect(outcome.artifact?.id).toBe(artifact.id);
  });
});

describe("custom user prompt setting", () => {
  it("round-trips through settings storage and defaults to empty", () => {
    const backend = new FakeStorage();
    expect(loadSettings(backend).customUserPrompt).toBe("");
    saveSettings({ ...settingsFixture, customUserPrompt: "Use Hebrew labels." }, backend);
    expect(loadSettings(backend).customUserPrompt).toBe("Use Hebrew labels.");
  });

  it("caps an over-long stored prompt instead of bricking settings", () => {
    const backend = new FakeStorage();
    saveSettings({ ...settingsFixture, customUserPrompt: "x".repeat(9_000) }, backend);
    expect(loadSettings(backend).customUserPrompt).toHaveLength(4_000);
  });
});
