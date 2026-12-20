/**
 * Composer slash commands (Open WebUI concept, Manimize-sized set).
 * Pure parse: the composer performs the action. /explain and /python
 * prefix the prompt so the existing pipeline routes the turn (explain
 * outcome / Python escape hatch); they never bypass it.
 */

export interface SlashCommand {
  readonly name: string;
  readonly hint: string;
}

export const SLASH_COMMANDS: readonly SlashCommand[] = [
  { name: "explain", hint: "/explain <topic> — explain in text, scene untouched" },
  { name: "python", hint: "/python <scene> — build via Python code" },
  { name: "export", hint: "/export — open stage export/share" },
  { name: "new", hint: "/new — start a new chat" },
  { name: "help", hint: "/help — list these commands" },
];

export type SlashAction =
  | { readonly kind: "send"; readonly prompt: string }
  | { readonly kind: "new" }
  | { readonly kind: "export" }
  | { readonly kind: "help" }
  /** Command needs an argument: put this text back in the composer. */
  | { readonly kind: "insert"; readonly text: string };

const EXPLAIN_PREFIX = "Explain step by step in text only, do not change the scene: ";
const PYTHON_PREFIX = "Use Python code to build this scene: ";

export function parseSlashCommand(input: string): SlashAction {
  const trimmed = input.trim();
  const match = /^\/([a-z]+)(?:\s+([\s\S]*))?$/.exec(trimmed);
  if (match === null) return { kind: "send", prompt: input };
  const name = match[1] ?? "";
  const argument = (match[2] ?? "").trim();
  switch (name) {
    case "explain":
      return argument.length > 0
        ? { kind: "send", prompt: EXPLAIN_PREFIX + argument }
        : { kind: "insert", text: "/explain " };
    case "python":
      return argument.length > 0
        ? { kind: "send", prompt: PYTHON_PREFIX + argument }
        : { kind: "insert", text: "/python " };
    case "export":
      return { kind: "export" };
    case "new":
      return { kind: "new" };
    case "help":
      return { kind: "help" };
    default:
      // Unknown /word is literal prompt text, not an error.
      return { kind: "send", prompt: input };
  }
}

/** Commands matching a partial "/ex" draft, for the hint row. */
export function slashHintsFor(draft: string): readonly SlashCommand[] {
  const match = /^\/([a-z]*)$/.exec(draft.trim());
  if (match === null) return [];
  const partial = match[1] ?? "";
  return SLASH_COMMANDS.filter((command) => command.name.startsWith(partial));
}
