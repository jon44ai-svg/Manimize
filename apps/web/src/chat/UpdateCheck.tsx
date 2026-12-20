import { useState } from "react";

/** In-app update check against GitHub Releases; prompt only, never installs. */
export const APP_VERSION = "0.2.1";
const RELEASES_URL = "https://api.github.com/repos/jon44ai-svg/Manimize/releases/latest";

type State =
  | { readonly phase: "idle" }
  | { readonly phase: "checking" }
  | { readonly phase: "current" }
  | { readonly phase: "available"; readonly tag: string; readonly url: string }
  | { readonly phase: "error"; readonly message: string };

export function UpdateCheck() {
  const [state, setState] = useState<State>({ phase: "idle" });
  const check = async (): Promise<void> => {
    setState({ phase: "checking" });
    try {
      const response = await fetch(RELEASES_URL, { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
      const body: unknown = await response.json();
      const record = typeof body === "object" && body !== null ? body : {};
      const tag =
        "tag_name" in record && typeof record.tag_name === "string" ? record.tag_name : "";
      const url =
        "html_url" in record && typeof record.html_url === "string" ? record.html_url : "";
      const latest = tag.replace(/^android-v/, "");
      setState(
        latest !== "" && latest !== APP_VERSION
          ? { phase: "available", tag, url }
          : { phase: "current" },
      );
    } catch (error) {
      setState({
        phase: "error",
        message: error instanceof Error ? error.message : "check failed",
      });
    }
  };
  return (
    <div className="update-check" data-testid="update-check">
      <p>Manimize {APP_VERSION}</p>
      <button type="button" data-testid="update-check-button" onClick={() => void check()}>
        Check for updates
      </button>
      {state.phase === "checking" && <p>Checking…</p>}
      {state.phase === "current" && <p>Up to date.</p>}
      {state.phase === "available" && (
        <p>
          Update {state.tag} available —{" "}
          <a href={state.url} target="_blank" rel="noreferrer">
            download the APK
          </a>{" "}
          and install it over this version.
        </p>
      )}
      {state.phase === "error" && <p role="alert">Update check failed: {state.message}</p>}
    </div>
  );
}
