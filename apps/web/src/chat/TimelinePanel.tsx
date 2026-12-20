import {
  TEMPO_MAX,
  TEMPO_MIN,
  TRACK_MIN_DURATION_SECONDS,
  effectiveDurationSeconds,
  timelineTempo,
  trackTiming,
  withSceneDuration,
  withTempo,
  withTrackTiming,
  type Easing,
  type Scene,
  type Track,
} from "@manimize/ir";
import "./timeline-panel.css";

/**
 * Movement-times editor: global tempo, scene duration, and per-track
 * delay/duration/easing. Pure view over the IR edit helpers in
 * @manimize/ir (timeline-edit) — every control emits a whole new Scene
 * via onSceneChange; SceneStage owns where that scene lives.
 */

const EASINGS: readonly Easing[] = [
  "linear",
  "easeIn",
  "easeOut",
  "easeInOut",
  "smoothstep",
  "step",
];
const TEMPO_STEP = 0.05;
const TIME_STEP_SECONDS = 0.05;
const DURATION_SLIDER_MAX_SECONDS = 30;

export interface TimelinePanelProps {
  readonly scene: Scene;
  readonly disabled: boolean;
  onSceneChange(scene: Scene): void;
}

export function TimelinePanel(props: TimelinePanelProps) {
  const { scene } = props;
  const tempo = timelineTempo(scene.timeline);
  return (
    <details className="timeline-panel" data-testid="timeline-panel">
      <summary>Movement times · {tempo.toFixed(2)}×</summary>
      <label className="timeline-row">
        <span>
          Tempo: {tempo.toFixed(2)}× (plays in {effectiveDurationSeconds(scene).toFixed(1)}s)
        </span>
        <input
          type="range"
          data-testid="tempo"
          aria-label="Tempo"
          min={TEMPO_MIN}
          max={TEMPO_MAX}
          step={TEMPO_STEP}
          value={tempo}
          disabled={props.disabled}
          onChange={(event) => props.onSceneChange(withTempo(scene, Number(event.target.value)))}
        />
      </label>
      <label className="timeline-row">
        <span>Scene duration: {scene.timeline.duration.toFixed(1)}s</span>
        <input
          type="range"
          data-testid="scene-duration"
          aria-label="Scene duration seconds"
          min={1}
          max={Math.max(DURATION_SLIDER_MAX_SECONDS, scene.timeline.duration)}
          step={0.5}
          value={scene.timeline.duration}
          disabled={props.disabled}
          onChange={(event) =>
            props.onSceneChange(withSceneDuration(scene, Number(event.target.value)))
          }
        />
      </label>
      {scene.timeline.tracks.length === 0 && (
        <p className="timeline-empty">No movement tracks yet. Ask for animation in chat.</p>
      )}
      {scene.timeline.tracks.map((track) => (
        <TrackRow key={track.id} track={track} {...props} />
      ))}
    </details>
  );
}

function TrackRow(props: TimelinePanelProps & { readonly track: Track }) {
  const { scene, track } = props;
  const timing = trackTiming(track);
  const sceneDuration = scene.timeline.duration;
  const edit = (change: Parameters<typeof withTrackTiming>[2]) =>
    props.onSceneChange(withTrackTiming(scene, track.id, change));
  return (
    <fieldset className="timeline-track" data-testid={`track-${track.id}`}>
      <legend>{`${track.targetId} · ${track.property}`}</legend>
      <label className="timeline-row">
        <span>Delay: {timing.delaySeconds.toFixed(2)}s</span>
        <input
          type="range"
          data-testid={`track-delay-${track.id}`}
          aria-label={`Delay for ${track.id}`}
          min={0}
          max={Math.max(0, sceneDuration - timing.durationSeconds)}
          step={TIME_STEP_SECONDS}
          value={timing.delaySeconds}
          disabled={props.disabled}
          onChange={(event) => edit({ delaySeconds: Number(event.target.value) })}
        />
      </label>
      <label className="timeline-row">
        <span>Duration: {timing.durationSeconds.toFixed(2)}s</span>
        <input
          type="range"
          data-testid={`track-duration-${track.id}`}
          aria-label={`Duration for ${track.id}`}
          min={TRACK_MIN_DURATION_SECONDS}
          max={Math.max(TRACK_MIN_DURATION_SECONDS, sceneDuration - timing.delaySeconds)}
          step={TIME_STEP_SECONDS}
          value={timing.durationSeconds}
          disabled={props.disabled || timing.durationSeconds === 0}
          onChange={(event) => edit({ durationSeconds: Number(event.target.value) })}
        />
      </label>
      <label className="timeline-row timeline-easing">
        <span>Easing</span>
        <select
          data-testid={`track-easing-${track.id}`}
          aria-label={`Easing for ${track.id}`}
          value={timing.easing}
          disabled={props.disabled}
          onChange={(event) => {
            const easing = EASINGS.find((candidate) => candidate === event.target.value);
            if (easing !== undefined) edit({ easing });
          }}
        >
          {EASINGS.map((easing) => (
            <option key={easing} value={easing}>
              {easing}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}
