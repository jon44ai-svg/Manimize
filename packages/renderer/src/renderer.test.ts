import { describe, expect, it } from "vitest";
import { parseScene } from "@manimize/ir";
import { DEFAULT_CAMERA, createStubRenderer } from "./index.js";

describe("StubRenderer", () => {
  it("records frames through the Renderer port", () => {
    const renderer = createStubRenderer();
    const scene = parseScene({
      version: 1,
      id: "s",
      title: "S",
      size: { width: 640, height: 360 },
      timeline: { duration: 1 },
    });
    renderer.render(scene, { time: 0.5, params: {}, camera: DEFAULT_CAMERA });
    expect(renderer.kind).toBe("stub");
    expect(renderer.frameCount).toBe(1);
    expect(renderer.lastScene?.id).toBe("s");
    expect(renderer.lastState?.time).toBe(0.5);
  });
});
