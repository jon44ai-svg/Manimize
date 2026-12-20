/**
 * One deadline + user-cancel composition for discovery fetches (model
 * list / catalog). The caller owns the controller: `cancel()` aborts as
 * a user cancel (distinct message), the timer aborts as a timeout that
 * names what was being fetched instead of a bare "signal timed out".
 */
export interface FetchControl {
  readonly signal: AbortSignal;
  cancel(): void;
  dispose(): void;
  readonly cancelled: boolean;
  readonly timedOut: boolean;
}

export function createFetchControl(timeoutMs: number): FetchControl {
  const controller = new AbortController();
  let cancelled = false;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("fetch deadline exceeded"));
  }, timeoutMs);
  return {
    signal: controller.signal,
    cancel: () => {
      cancelled = true;
      controller.abort(new Error("fetch cancelled by user"));
    },
    dispose: () => clearTimeout(timer),
    get cancelled() {
      return cancelled;
    },
    get timedOut() {
      return timedOut;
    },
  };
}

function isTimeoutError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "TimeoutError" || /timed out|timeout|deadline/i.test(error.message);
}

/** Human fetch failure naming the resource, the deadline, and the way out. */
export function describeFetchFailure(input: {
  readonly what: string;
  readonly timeoutMs: number;
  readonly error: unknown;
  readonly control: FetchControl;
  readonly fallbackHint: string;
}): string {
  if (input.control.cancelled) return `${input.what} fetch cancelled. ${input.fallbackHint}`;
  if (input.control.timedOut || isTimeoutError(input.error)) {
    const seconds = Math.round(input.timeoutMs / 1000);
    return `${input.what} timed out after ${seconds}s (slow network or provider). Retry, or ${input.fallbackHint}`;
  }
  const detail = input.error instanceof Error ? input.error.message : String(input.error);
  return `${input.what} failed: ${detail} Retry, or ${input.fallbackHint}`;
}
