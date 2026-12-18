/**
 * M2 tunables. Every cap, threshold and timeout that shapes generation or
 * decision behaviour lives here (config, not magic literals in logic).
 */
export const GENERATION_LIMITS = {
  maxRepairAttempts: 3,
  maxOutputTokens: 8192,
  requestTimeoutMs: 120_000,
  decisionTimeoutMs: 8_000,
  maxNodes: 240,
  maxTracks: 120,
  maxParameters: 24,
  maxKeyframesPerTrack: 120,
  maxDurationSeconds: 120,
  maxPlotSamples: 4096,
  maxExpressionLength: 500,
  maxSceneJsonBytes: 512_000,
  maxPromptChars: 20_000,
  maxHistoryMessages: 24,
} as const;

export const DECISION_THRESHOLDS = {
  /** noul >= this: treat prompt as injection/unsafe and refuse generation. */
  injectionRefuse: 0.85,
  /** choice confidence below this: fall back to heuristic routing. */
  intentMinConfidence: 0.55,
  /** normalized quality score (0..1) below this: one auto-repair pass. */
  qualityAutoRepairBelow: 0.45,
  /** template choice probability at/above this is surfaced as a hint. */
  templateHintMinProbability: 0.35,
} as const;

export const STORAGE_KEYS = {
  providers: "manimize.providers.v1",
  decisionProvider: "manimize.decisionProvider.v1",
  rememberedKeys: "manimize.rememberedKeys.v1",
  sessionKeys: "manimize.sessionKeys.v1",
} as const;
