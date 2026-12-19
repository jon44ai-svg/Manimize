import { useCallback, useEffect, useRef, useState } from "react";
import type { Scene } from "@manimize/ir";
import type { ViewTransform } from "../chat/viewTransform";
import { buildExportFrameSource } from "./frameSource";
import { exportErrorMessage, isAbortError, probeSupport, runExport } from "./runExport";
import { settingsFromChoices, type ExportChoices } from "./settings";
import type { ExportProgress, ExportResult, ExportSupport } from "./types";

/** Export job lifecycle: probing -> idle -> running -> done | error. */

type ExportJobState =
  | { readonly phase: "idle" }
  | { readonly phase: "running"; readonly progress: ExportProgress | null }
  | { readonly phase: "done"; readonly result: ExportResult; readonly downloadUrl: string }
  | { readonly phase: "error"; readonly message: string };

export interface ExportJob {
  /** null while probing or when the encoder failed to load. */
  readonly support: ExportSupport | null;
  readonly supportProbed: boolean;
  readonly state: ExportJobState;
  start(request: ExportStartRequest): void;
  cancel(): void;
}

interface ExportStartRequest {
  readonly scene: Scene;
  readonly params: Readonly<Record<string, number>>;
  readonly view: ViewTransform;
  readonly choices: ExportChoices;
  readonly pngAtSeconds: number;
}

export function useExportJob(panelOpen: boolean): ExportJob {
  const [support, setSupport] = useState<ExportSupport | null>(null);
  const [supportProbed, setSupportProbed] = useState(false);
  const [state, setState] = useState<ExportJobState>({ phase: "idle" });
  const abortRef = useRef<AbortController | null>(null);
  const downloadUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!panelOpen || supportProbed) return;
    let cancelled = false;
    void probeSupport().then((probed) => {
      if (cancelled) return;
      setSupport(probed);
      setSupportProbed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [panelOpen, supportProbed]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (downloadUrlRef.current !== null) URL.revokeObjectURL(downloadUrlRef.current);
    },
    [],
  );

  const start = useCallback((request: ExportStartRequest) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ phase: "running", progress: null });
    void (async () => {
      try {
        const source = await buildExportFrameSource(request.scene, request.params, request.view);
        const result = await runExport({
          source,
          settings: settingsFromChoices(request.choices),
          pngAtSeconds: request.pngAtSeconds,
          signal: controller.signal,
          onProgress: (progress) => setState({ phase: "running", progress }),
        });
        if (downloadUrlRef.current !== null) URL.revokeObjectURL(downloadUrlRef.current);
        const downloadUrl = URL.createObjectURL(result.blob);
        downloadUrlRef.current = downloadUrl;
        setState({ phase: "done", result, downloadUrl });
      } catch (error) {
        if (isAbortError(error) || controller.signal.aborted) {
          setState({ phase: "idle" });
        } else {
          setState({ phase: "error", message: exportErrorMessage(error) });
        }
      }
    })();
  }, []);

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  return { support, supportProbed, state, start, cancel };
}
