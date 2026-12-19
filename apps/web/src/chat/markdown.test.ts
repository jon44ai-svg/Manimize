import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdown } from "./markdown";

describe("parseMarkdown", () => {
  it("parses paragraphs, lists, headings, code fences, and display tex", () => {
    const blocks = parseMarkdown(
      "# Derivative\n\nThe slope is $f'(x)$.\n\n- **rise**\n- run\n\n```ts\nconst x = 1;\n```\n\n$$\\int_0^1 x\\,dx$$",
    );
    expect(blocks.map((block) => block.kind)).toEqual([
      "heading",
      "paragraph",
      "list",
      "code",
      "tex",
    ]);
    const list = blocks[2];
    expect(list?.kind === "list" ? list.items.length : 0).toBe(2);
  });

  it("keeps raw HTML as plain text tokens (never markup)", () => {
    const blocks = parseMarkdown("<script>alert(1)</script> and <b>bold?</b>");
    expect(blocks).toEqual([
      {
        kind: "paragraph",
        inline: [{ kind: "text", text: "<script>alert(1)</script> and <b>bold?</b>" }],
      },
    ]);
  });
});

describe("parseInline", () => {
  it("tokenizes bold, code, italic, and inline tex", () => {
    expect(parseInline("a **b** `c` *d* $x^2$ e")).toEqual([
      { kind: "text", text: "a " },
      { kind: "bold", text: "b" },
      { kind: "text", text: " " },
      { kind: "code", text: "c" },
      { kind: "text", text: " " },
      { kind: "italic", text: "d" },
      { kind: "text", text: " " },
      { kind: "tex", tex: "x^2" },
      { kind: "text", text: " e" },
    ]);
  });

  it("does not treat prices as tex across lines", () => {
    expect(parseInline("costs $5\nand $6")).toEqual([{ kind: "text", text: "costs $5\nand $6" }]);
  });
});
