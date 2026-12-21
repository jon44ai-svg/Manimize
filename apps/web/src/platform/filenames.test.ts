import { describe, expect, it } from "vitest";
import { datedExportFilename, isoDateOf, slugifyTitle } from "./filenames.js";

const DATE = new Date(2026, 11, 21);

describe("datedExportFilename", () => {
  it("is title slug + local date + extension", () => {
    expect(datedExportFilename("Pendulum Waves!", "mp4", DATE)).toBe(
      "pendulum-waves-2026-12-21.mp4",
    );
    expect(datedExportFilename("Circles, explained", "manimize.json", DATE)).toBe(
      "circles-explained-2026-12-21.manimize.json",
    );
    expect(datedExportFilename("manimize-logs", "json", DATE)).toBe(
      "manimize-logs-2026-12-21.json",
    );
  });

  it("never produces an empty or path-like name", () => {
    expect(slugifyTitle("!!!")).toBe("manimize-export");
    expect(slugifyTitle("../../etc/passwd")).toBe("etc-passwd");
    expect(datedExportFilename("", "txt", DATE)).toBe("manimize-export-2026-12-21.txt");
  });

  it("pads month and day", () => {
    expect(isoDateOf(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
