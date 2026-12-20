import { useState } from "react";
import type { Scene } from "@manimize/ir";
import { showToast } from "../platform/index";
import { copyShareLink } from "../share/link";

/**
 * Copy-share-link row inside the export panel. Clipboard first; the URL
 * also lands in a selectable input as the manual-copy fallback. The
 * link carries the scene only (see share/codec.ts).
 */

type ShareLinkState =
  | { readonly phase: "idle" }
  | { readonly phase: "ready"; readonly url: string; readonly copied: boolean }
  | { readonly phase: "error"; readonly message: string };

export function ShareLinkSection(props: { readonly scene: Scene }) {
  const [shareLink, setShareLink] = useState<ShareLinkState>({ phase: "idle" });
  const copyLink = () => {
    void copyShareLink(props.scene).then((result) => {
      if (result.ok && result.copied) showToast("success", "Share link copied.");
      if (!result.ok) showToast("error", result.message);
      setShareLink(
        result.ok
          ? { phase: "ready", url: result.url, copied: result.copied }
          : { phase: "error", message: result.message },
      );
    });
  };
  return (
    <div className="export-share-link">
      <button type="button" data-testid="share-link-copy" onClick={copyLink}>
        Copy share link
      </button>
      {shareLink.phase === "ready" && (
        <>
          <span className="export-note">
            {shareLink.copied ? "Link copied." : "Copy this link:"}
          </span>
          <input
            type="text"
            readOnly
            data-testid="share-link-url"
            value={shareLink.url}
            aria-label="Share link"
            onFocus={(event) => event.target.select()}
          />
        </>
      )}
      {shareLink.phase === "error" && <p className="export-error">{shareLink.message}</p>}
    </div>
  );
}
