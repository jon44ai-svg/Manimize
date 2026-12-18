import { describe, expect, it } from "vitest";
import { applyPatch, parsePointer } from "./patch.js";
import { validatePatchOps } from "./patch-ops.js";

const doc = { title: "Sine", nodes: [{ id: "a" }, { id: "b" }], meta: { "a/b": 1, "c~d": 2 } };

describe("parsePointer", () => {
  it("unescapes ~1 and ~0 and accepts root", () => {
    expect(parsePointer("")).toEqual([]);
    expect(parsePointer("/meta/a~1b")).toEqual(["meta", "a/b"]);
    expect(parsePointer("/meta/c~0d")).toEqual(["meta", "c~d"]);
    expect(parsePointer("title")).toBeNull();
    expect(parsePointer("/meta/a~2b")).toBeNull();
  });
});

describe("applyPatch", () => {
  it("adds, replaces and removes object members without mutating input", () => {
    const result = applyPatch(doc, [
      { op: "replace", path: "/title", value: "Cosine" },
      { op: "add", path: "/extra", value: true },
      { op: "remove", path: "/meta/c~0d" },
    ]);
    expect(result).toEqual({
      ok: true,
      doc: { title: "Cosine", nodes: doc.nodes, meta: { "a/b": 1 }, extra: true },
    });
    expect(doc.title).toBe("Sine");
  });

  it("inserts into arrays, appends with -, and removes by index", () => {
    const result = applyPatch(doc, [
      { op: "add", path: "/nodes/1", value: { id: "x" } },
      { op: "add", path: "/nodes/-", value: { id: "z" } },
      { op: "remove", path: "/nodes/0" },
    ]);
    expect(result.ok && result.doc).toEqual({
      ...doc,
      nodes: [{ id: "x" }, { id: "b" }, { id: "z" }],
    });
  });

  it("moves and copies values", () => {
    const result = applyPatch(doc, [
      { op: "copy", path: "/meta/copy", from: "/title" },
      { op: "move", path: "/meta/moved", from: "/meta/a~1b" },
    ]);
    expect(result.ok && result.doc).toEqual({
      ...doc,
      meta: { "c~d": 2, copy: "Sine", moved: 1 },
    });
  });

  it("test op passes on deep equality and fails typed otherwise", () => {
    expect(applyPatch(doc, [{ op: "test", path: "/nodes", value: doc.nodes }]).ok).toBe(true);
    const failed = applyPatch(doc, [{ op: "test", path: "/title", value: "Nope" }]);
    expect(failed.ok === false && failed.error.code).toBe("test_failed");
    expect(failed.ok === false && failed.error.opIndex).toBe(0);
  });

  it("replaces the whole document at root", () => {
    expect(applyPatch(doc, [{ op: "replace", path: "", value: { fresh: 1 } }])).toEqual({
      ok: true,
      doc: { fresh: 1 },
    });
  });

  it("reports typed errors for missing paths, bad indexes and own-child moves", () => {
    const missing = applyPatch(doc, [{ op: "replace", path: "/nope", value: 1 }]);
    expect(missing.ok === false && missing.error.code).toBe("path_not_found");
    const index = applyPatch(doc, [{ op: "remove", path: "/nodes/9" }]);
    expect(index.ok === false && index.error.code).toBe("index_out_of_range");
    const leadingZero = applyPatch(doc, [{ op: "remove", path: "/nodes/01" }]);
    expect(leadingZero.ok === false && leadingZero.error.code).toBe("index_out_of_range");
    const ownChild = applyPatch(doc, [{ op: "move", path: "/meta/inner", from: "/meta" }]);
    expect(ownChild.ok === false && ownChild.error.code).toBe("move_into_own_child");
    const forbidden = applyPatch(doc, [{ op: "add", path: "/__proto__", value: {} }]);
    expect(forbidden.ok === false && forbidden.error.code).toBe("forbidden_key");
  });

  it("stops at the first failing op and reports its index", () => {
    const result = applyPatch(doc, [
      { op: "replace", path: "/title", value: "X" },
      { op: "remove", path: "/missing" },
      { op: "replace", path: "/title", value: "Y" },
    ]);
    expect(result.ok === false && result.error.opIndex).toBe(1);
  });
});

describe("validatePatchOps", () => {
  it("accepts well-formed ops of every kind", () => {
    const result = validatePatchOps([
      { op: "add", path: "/a", value: 1 },
      { op: "remove", path: "/b" },
      { op: "move", path: "/c", from: "/d" },
      { op: "test", path: "/e", value: null },
    ]);
    expect(result.ok && result.ops).toHaveLength(4);
  });

  it("rejects unknown ops, missing values, bad pointers and empty lists", () => {
    expect(validatePatchOps([]).ok).toBe(false);
    expect(validatePatchOps("nope").ok).toBe(false);
    expect(validatePatchOps([{ op: "frobnicate", path: "/a" }]).ok).toBe(false);
    expect(validatePatchOps([{ op: "add", path: "/a" }]).ok).toBe(false);
    expect(validatePatchOps([{ op: "add", path: "a", value: 1 }]).ok).toBe(false);
    expect(validatePatchOps([{ op: "copy", path: "/a" }]).ok).toBe(false);
  });
});
