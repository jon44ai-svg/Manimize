const EXAMPLE_PROMPTS: readonly string[] = [
  "Plot sin(x) with an amplitude slider",
  "Animate a pendulum and show its energy",
  "Visualize binary search on a sorted array",
  "Explain the derivative of x³ with a moving tangent",
];

/** Empty-state suggestion chips: one tap sends the prompt. */
export function ExamplePrompts({ onSend }: { onSend(prompt: string): void }) {
  return (
    <div className="chat-examples">
      {EXAMPLE_PROMPTS.map((example) => (
        <button
          key={example}
          type="button"
          data-testid="suggestion-chip"
          className="chat-example"
          onClick={() => onSend(example)}
        >
          {example}
        </button>
      ))}
    </div>
  );
}
