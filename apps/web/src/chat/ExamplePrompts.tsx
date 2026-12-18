const EXAMPLE_PROMPTS: readonly string[] = [
  "Plot sin(x) with an amplitude slider",
  "Animate a pendulum and show its energy",
  "Visualize binary search on a sorted array",
];

export function ExamplePrompts({ onPick }: { onPick(prompt: string): void }) {
  return (
    <div className="chat-examples">
      {EXAMPLE_PROMPTS.map((example) => (
        <button
          key={example}
          type="button"
          className="chat-example"
          onClick={() => onPick(example)}
        >
          {example}
        </button>
      ))}
    </div>
  );
}
