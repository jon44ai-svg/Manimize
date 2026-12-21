import { useEffect, useRef } from "react";
import { showToast, toastForSaveResult } from "../platform/index";
import { saveExportBlob } from "./fileShare";
import { saveNarrationFiles, type NarrationTexts } from "./narrationExport";
import type { ExportJob } from "./useExportJob";

/**
 * Completes the primary Download action: when encoding finishes, the
 * file is saved immediately through the platform port (toast carries
 * the saved path or the failure reason), plus narration sidecars when
 * ticked. Guarded per result object so re-renders and later checkbox
 * toggles never re-download; the result-row buttons remain for an
 * explicit re-download / manifest / share. Encode failures toast in
 * addition to the inline error.
 */
export function useExportDownload(
  job: ExportJob,
  sceneTitle: string,
  narration: NarrationTexts,
  includeNarration: boolean,
): void {
  const savedResultRef = useRef<object | null>(null);
  const toastedErrorRef = useRef<string | null>(null);
  const { state } = job;

  useEffect(() => {
    if (state.phase === "error" && toastedErrorRef.current !== state.message) {
      toastedErrorRef.current = state.message;
      showToast("error", state.message);
    }
    if (state.phase !== "done" || savedResultRef.current === state.result) return;
    savedResultRef.current = state.result;
    const { result } = state;
    void (async () => {
      toastForSaveResult(await saveExportBlob(result.blob, result.filename));
      if (includeNarration) {
        for (const outcome of await saveNarrationFiles(sceneTitle, narration)) {
          toastForSaveResult(outcome);
        }
      }
    })();
  }, [state, includeNarration, narration, sceneTitle]);
}
