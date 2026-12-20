/**
 * Generation pipeline public surface. Coordinator re-exports this from
 * packages/llm/src/index.ts and wires decision hooks + expression checker.
 */
export { PIPELINE_CONFIG } from "./config.js";
export { AUTO_FIX_KINDS } from "./envelope.js";
export type {
  ArtifactBlockOp,
  AutoFix,
  AutoFixKind,
  EnvelopeKind,
  ExpressionChecker,
  GenerationEnvelope,
  PatchOp,
  ValidateOptions,
  ValidateResult,
  ValidationIssue,
  ValidationIssueCode,
} from "./envelope.js";
export { extractJson, type ExtractResult } from "./extract-json.js";
export { autoFixScene, type SceneAutoFixResult } from "./scene-auto-fix.js";
export { resolveIdAlias } from "./auto-fix-alias.js";
export {
  GenerationFsm,
  isTerminalState,
  transition,
  type GenerationFsmEvent,
  type GenerationState,
} from "./fsm.js";
export { generateScene } from "./generate.js";
export {
  NO_DECISION_HOOKS,
  type DecisionHooks,
  type GenerationEvent,
  type GenerationInput,
  type GenerationResult,
  type PythonTurnInfo,
  type GuardOutcome,
  type QualityOutcome,
  type RepairTriageOutcome,
  type RouteOutcome,
  type TemplateHintOutcome,
} from "./generation-types.js";
export {
  applyPatch,
  parsePointer,
  type PatchError,
  type PatchErrorCode,
  type PatchResult,
} from "./patch.js";
export { validatePatchOps, type PatchOpsIssue, type PatchOpsResult } from "./patch-ops.js";
export { closeTruncatedJson, extractPartialScene } from "./partial.js";
export {
  buildRepairTurn,
  buildSystemPrompt,
  buildUserTurn,
  type RouteIntent,
  type TemplateCatalogEntry,
  type TemplateCatalogParam,
  type UserTurnInput,
} from "./prompt.js";
export {
  assemblePromptLayers,
  promptLayersToMessages,
  PROMPT_LAYER_NAMES,
  type PromptLayer,
  type PromptLayerName,
  type PromptLayersInput,
} from "./prompt-layers.js";
export {
  ENVELOPE_SCHEMA_NAME,
  artifactJsonSchema,
  envelopeJsonSchema,
  envelopeJsonSchemaFor,
  patchOpsJsonSchema,
  sceneJsonSchema,
  type JsonSchema,
} from "./schema-json.js";
export { conservativeExpressionCheck, sceneCapIssues } from "./scene-caps.js";
export { validateEnvelope, validateRawOutput } from "./validate-output.js";
export {
  buildCompactRepair,
  buildQualityRepair,
  type CompactRepair,
  type RepairInput,
} from "./repair-prompt.js";
export {
  BUDGET_STOP_REASONS,
  DEFAULT_TURN_BUDGET,
  TurnBudget,
  issueSignature,
  type BudgetStop,
  type BudgetStopReason,
  type TurnBudgetCaps,
} from "./turn-budget.js";
