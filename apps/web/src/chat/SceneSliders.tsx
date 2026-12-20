import type { Scene } from "@manimize/ir";

export function defaultSceneParams(scene: Scene): Record<string, number> {
  const params: Record<string, number> = {};
  for (const parameter of scene.parameters) params[parameter.id] = parameter.default;
  return params;
}

/** Parameter sliders for the chat stage; values live in SceneStage. */
export function SceneSliders(props: {
  readonly scene: Scene;
  readonly params: Record<string, number>;
  onParamChange(id: string, value: number): void;
}) {
  return (
    <div className="scene-sliders">
      {props.scene.parameters.map((parameter) => {
        const value = props.params[parameter.id] ?? parameter.default;
        return (
          <label key={parameter.id} className="scene-slider">
            <span>
              {parameter.label}: {value.toFixed(2)}
              {parameter.unit === undefined ? "" : ` ${parameter.unit}`}
            </span>
            <input
              type="range"
              data-testid={`param-${parameter.id}`}
              aria-label={parameter.label}
              min={parameter.min}
              max={parameter.max}
              step={parameter.step ?? (parameter.max - parameter.min) / 100}
              value={value}
              onChange={(event) => props.onParamChange(parameter.id, Number(event.target.value))}
            />
          </label>
        );
      })}
      {props.scene.parameters.length === 0 && (
        <p className="scene-no-params">This scene has no sliders. Ask for one in chat.</p>
      )}
    </div>
  );
}
