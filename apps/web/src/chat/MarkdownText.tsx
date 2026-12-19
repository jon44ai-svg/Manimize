import { renderToString } from "katex";
import { parseMarkdown, type InlineToken, type MarkdownBlock } from "./markdown";

/**
 * Renders the markdown.ts token tree. Text tokens are React text nodes
 * (escaped by construction); the only innerHTML is KaTeX's own output
 * for extracted tex, rendered with trust disabled so \href/\htmlClass
 * in model output cannot inject markup.
 */

function Tex({ tex, display }: { readonly tex: string; readonly display: boolean }) {
  let html: string | null = null;
  try {
    html = renderToString(tex, { displayMode: display, trust: false, throwOnError: true });
  } catch {
    html = null;
  }
  if (html === null) return <code>{display ? `$$${tex}$$` : `$${tex}$`}</code>;
  return (
    <span
      className={display ? "chat-tex-display" : "chat-tex-inline"}
      // KaTeX-generated markup from extracted tex (trust: false above).
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function Inline({ tokens }: { readonly tokens: readonly InlineToken[] }) {
  return (
    <>
      {tokens.map((token, index) => {
        const key = `${index}-${token.kind}`;
        if (token.kind === "bold") return <strong key={key}>{token.text}</strong>;
        if (token.kind === "italic") return <em key={key}>{token.text}</em>;
        if (token.kind === "code") return <code key={key}>{token.text}</code>;
        if (token.kind === "tex") return <Tex key={key} tex={token.tex} display={false} />;
        return <span key={key}>{token.text}</span>;
      })}
    </>
  );
}

function Block({ block }: { readonly block: MarkdownBlock }) {
  if (block.kind === "heading") {
    return (
      <p className="chat-md-heading">
        <Inline tokens={block.inline} />
      </p>
    );
  }
  if (block.kind === "list") {
    return (
      <ul className="chat-md-list">
        {block.items.map((item, index) => (
          <li key={index}>
            <Inline tokens={item} />
          </li>
        ))}
      </ul>
    );
  }
  if (block.kind === "code") return <pre className="chat-md-code">{block.text}</pre>;
  if (block.kind === "tex") return <Tex tex={block.tex} display />;
  return (
    <p>
      <Inline tokens={block.inline} />
    </p>
  );
}

export function MarkdownText({ text }: { readonly text: string }) {
  return (
    <div className="chat-markdown">
      {parseMarkdown(text).map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </div>
  );
}
