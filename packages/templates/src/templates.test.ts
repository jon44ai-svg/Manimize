import { describe, expect, it } from "vitest";
import { validateScene } from "@manimize/ir";
import { getTemplate, listTemplates } from "./index.js";

describe("templates", () => {
  it("every template produces a valid scene", () => {
    expect(listTemplates().length).toBeGreaterThan(0);
    for (const template of listTemplates()) {
      expect(validateScene(template.create()).ok).toBe(true);
    }
    expect(getTemplate("blank")?.create().parameters[0]?.id).toBe("radius");
    expect(getTemplate("nope")).toBeUndefined();
  });
});
