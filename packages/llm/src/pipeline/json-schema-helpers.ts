/** Tiny JSON Schema builders shared by the scene/envelope schemas. */

export type JsonSchema = Readonly<Record<string, unknown>>;

export const schemaObject = (
  properties: Record<string, unknown>,
  required: readonly string[],
): JsonSchema => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
export const schemaString = (maxLength: number): JsonSchema => ({ type: "string", maxLength });
export const schemaNumber: JsonSchema = { type: "number" };
export const schemaId: JsonSchema = {
  type: "string",
  minLength: 1,
  maxLength: 128,
  pattern: "^[A-Za-z0-9][A-Za-z0-9._-]*$",
};
export const schemaVec3: JsonSchema = {
  type: "array",
  items: schemaNumber,
  minItems: 3,
  maxItems: 3,
};
export const schemaVec2: JsonSchema = {
  type: "array",
  items: schemaNumber,
  minItems: 2,
  maxItems: 2,
};
export const schemaNumericValue: JsonSchema = {
  anyOf: [schemaNumber, schemaObject({ param: schemaId }, ["param"])],
};
