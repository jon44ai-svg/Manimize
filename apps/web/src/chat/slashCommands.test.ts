import { describe, expect, it } from "vitest";
import { parseSlashCommand, slashHintsFor } from "./slashCommands";

describe("parseSlashCommand", () => {
  it("plain prompts pass through untouched", () => {
    expect(parseSlashCommand("Show a pendulum")).toEqual({
      kind: "send",
      prompt: "Show a pendulum",
    });
    expect(parseSlashCommand("/unknown thing")).toEqual({
      kind: "send",
      prompt: "/unknown thing",
    });
  });

  it("/explain and /python prefix the prompt for the pipeline", () => {
    expect(parseSlashCommand("/explain eigenvalues")).toEqual({
      kind: "send",
      prompt: "Explain step by step in text only, do not change the scene: eigenvalues",
    });
    expect(parseSlashCommand("/python a sine wave")).toEqual({
      kind: "send",
      prompt: "Use Python code to build this scene: a sine wave",
    });
  });

  it("argument-less /explain and /python insert instead of sending", () => {
    expect(parseSlashCommand("/explain")).toEqual({ kind: "insert", text: "/explain " });
    expect(parseSlashCommand("/python  ")).toEqual({ kind: "insert", text: "/python " });
  });

  it("/new, /export, /help are actions", () => {
    expect(parseSlashCommand("/new")).toEqual({ kind: "new" });
    expect(parseSlashCommand("/export")).toEqual({ kind: "export" });
    expect(parseSlashCommand("/help")).toEqual({ kind: "help" });
  });

  it("hints match partial commands only while typing the name", () => {
    expect(slashHintsFor("/").map((command) => command.name)).toContain("explain");
    expect(slashHintsFor("/ex").map((command) => command.name)).toEqual(["explain", "export"]);
    expect(slashHintsFor("/explain eigenvalues")).toEqual([]);
    expect(slashHintsFor("hello")).toEqual([]);
  });
});
