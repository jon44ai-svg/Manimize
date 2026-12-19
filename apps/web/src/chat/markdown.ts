/**
 * Tiny safe markdown subset for assistant explain/clarify text:
 * paragraphs, headings, lists, code fences, **bold**, *italic*,
 * `code`, and $tex$ / $$tex$$ (rendered with KaTeX by MarkdownText).
 * The parser produces a token tree only — model output is never fed to
 * dangerouslySetInnerHTML; text tokens render as React text nodes.
 */

export type InlineToken =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "bold"; readonly text: string }
  | { readonly kind: "italic"; readonly text: string }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "tex"; readonly tex: string };

export type MarkdownBlock =
  | { readonly kind: "paragraph"; readonly inline: readonly InlineToken[] }
  | { readonly kind: "heading"; readonly inline: readonly InlineToken[] }
  | { readonly kind: "list"; readonly items: readonly (readonly InlineToken[])[] }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "tex"; readonly tex: string };

const INLINE_PATTERN = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\$\$[^$]+\$\$|\$[^$\n]+\$)/g;

export function parseInline(text: string): readonly InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const raw = match[0];
    const at = match.index;
    if (at > cursor) tokens.push({ kind: "text", text: text.slice(cursor, at) });
    if (raw.startsWith("**")) tokens.push({ kind: "bold", text: raw.slice(2, -2) });
    else if (raw.startsWith("$$")) tokens.push({ kind: "tex", tex: raw.slice(2, -2).trim() });
    else if (raw.startsWith("$")) tokens.push({ kind: "tex", tex: raw.slice(1, -1).trim() });
    else if (raw.startsWith("`")) tokens.push({ kind: "code", text: raw.slice(1, -1) });
    else tokens.push({ kind: "italic", text: raw.slice(1, -1) });
    cursor = at + raw.length;
  }
  if (cursor < text.length) tokens.push({ kind: "text", text: text.slice(cursor) });
  return tokens;
}

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;

export function parseMarkdown(source: string): readonly MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const lines = source.split("\n");
  let paragraph: string[] = [];
  let list: (readonly InlineToken[])[] = [];
  const flushParagraph = (): void => {
    if (paragraph.length > 0) {
      blocks.push({ kind: "paragraph", inline: parseInline(paragraph.join("\n")) });
      paragraph = [];
    }
  };
  const flushList = (): void => {
    if (list.length > 0) {
      blocks.push({ kind: "list", items: list });
      list = [];
    }
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      flushParagraph();
      flushList();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").trim().startsWith("```")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      blocks.push({ kind: "code", text: code.join("\n") });
      continue;
    }
    if (trimmed.startsWith("$$") && trimmed.endsWith("$$") && trimmed.length > 4) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "tex", tex: trimmed.slice(2, -2).trim() });
      continue;
    }
    const heading = HEADING.exec(trimmed);
    if (heading !== null) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "heading", inline: parseInline(heading[1] ?? "") });
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item !== null) {
      flushParagraph();
      list.push(parseInline(item[1] ?? ""));
      continue;
    }
    if (trimmed.length === 0) {
      flushParagraph();
      flushList();
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return blocks;
}
