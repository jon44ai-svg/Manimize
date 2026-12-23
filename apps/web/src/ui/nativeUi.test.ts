import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Regression guard (Jon, 2026-12-24): no native/default UI elements.
 *  Every dropdown is ui/controls Picker, every toggle is Toggle,
 *  confirmations are ConfirmDialog, file inputs are hidden behind
 *  styled labels. Source-grep over apps/web/src. */

const SRC = join(process.cwd(), "apps/web/src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry) && !entry.endsWith(".test.ts") ? [path] : [];
  });
}

const files = sourceFiles(SRC).map((path) => ({
  path: path.slice(SRC.length + 1),
  text: readFileSync(path, "utf8"),
}));

function offenders(pattern: RegExp): string[] {
  return files.filter((file) => pattern.test(file.text)).map((file) => file.path);
}

describe("no native UI elements", () => {
  it("has no native <select> anywhere", () => {
    expect(offenders(/<select[\s>]/)).toEqual([]);
  });

  it("has no native checkbox/radio/date/time/color inputs", () => {
    expect(offenders(/type="(checkbox|radio|date|time|color)"/)).toEqual([]);
  });

  it("has no window.confirm/alert/prompt", () => {
    expect(offenders(/window\.(confirm|alert|prompt)\s*\(/)).toEqual([]);
  });

  it("every file input is hidden behind a styled label/button", () => {
    const visible = files
      .filter((file) => file.text.includes('type="file"'))
      .filter((file) => !/ctl-file-input|chat-import-input|artifact-import-input/.test(file.text))
      .map((file) => file.path);
    expect(visible).toEqual([]);
  });
});
