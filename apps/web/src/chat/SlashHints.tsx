import { SLASH_COMMANDS, type SlashCommand } from "./slashCommands";

/** Tappable slash-command completions while the draft is "/ex…". */
export function SlashHints(props: {
  readonly hints: readonly SlashCommand[];
  onPick(name: string): void;
}) {
  if (props.hints.length === 0) return null;
  return (
    <div className="slash-hints">
      {props.hints.map((command) => (
        <button
          key={command.name}
          type="button"
          data-testid={`slash-hint-${command.name}`}
          onClick={() => props.onPick(command.name)}
        >
          /{command.name}
        </button>
      ))}
    </div>
  );
}

/** /help output: the whole command set, inline above the composer. */
export function SlashHelp(props: { onClose(): void }) {
  return (
    <div className="slash-help" data-testid="slash-help">
      {SLASH_COMMANDS.map((command) => (
        <p key={command.name}>{command.hint}</p>
      ))}
      <button type="button" onClick={props.onClose}>
        Close
      </button>
    </div>
  );
}
