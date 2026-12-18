export {
  SCENE_IR_VERSION,
  easingSchema,
  keyframeSchema,
  nodeSchema,
  numericValueSchema,
  parameterSchema,
  sceneSchema,
  styleSchema,
  timelineSchema,
  trackSchema,
  transformSchema,
  vec3Schema,
  type Easing,
  type Keyframe,
  type NodeKind,
  type NumericValue,
  type Parameter,
  type Scene,
  type SceneInput,
  type SceneNode,
  type Style,
  type Timeline,
  type Track,
  type Transform,
  type Vec3,
} from "./schema.js";
export {
  SceneValidationError,
  parseScene,
  validateScene,
  type SceneIssue,
  type SceneIssueCode,
  type ValidationResult,
} from "./validate.js";
export { parseExpression, type ExpressionParseResult } from "./expression.js";
export { hashScene, stableStringify } from "./hash.js";
export { sceneToFrame } from "./adapter.js";
