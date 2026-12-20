/** Learned-reliability record/outcome/warning shapes (reliability.ts). */

export const MODEL_OUTCOMES = {
  success: "success",
  invalidOutput: "invalid-output",
  empty: "empty",
  length: "length",
  providerError: "provider-error",
  budgetStop: "budget-stop",
} as const;
export type ModelOutcome = (typeof MODEL_OUTCOMES)[keyof typeof MODEL_OUTCOMES];

export interface ModelReliabilityRecord {
  readonly providerId: string;
  readonly baseUrl: string;
  readonly model: string;
  readonly successes: number;
  readonly failures: number;
  readonly consecutiveFailures: number;
  readonly lastOutcome: ModelOutcome;
  /** ISO timestamp of the last recorded outcome. */
  readonly updatedAt: string;
}

export interface ReliabilityWarning {
  readonly level: "warn";
  readonly message: string;
  readonly successes: number;
  readonly failures: number;
  readonly consecutiveFailures: number;
  /** failures / (successes + failures), 0..1. */
  readonly failureRate: number;
  readonly lastOutcome: ModelOutcome;
}

/** Storage seam: localStorage in the app, a Map-backed fake in tests. */
export interface ReliabilityStorageAdapter {
  read(): string | null;
  write(value: string): void;
}
