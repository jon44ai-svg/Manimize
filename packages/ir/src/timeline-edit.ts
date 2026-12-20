import {
  TEMPO_DEFAULT,
  TEMPO_MAX,
  TEMPO_MIN,
  type Easing,
  type Scene,
  type Timeline,
  type Track,
} from "./schema.js";

/**
 * Movement-time model: global tempo + per-track delay/duration/easing.
 *
 * Two clocks: scene time (keyframe times, timeline.duration — what the
 * LLM authors) and playback time (what the viewer/export sees).
 * playback = scene / tempo. Tempo absent means 1 and is never injected
 * into a scene, so old scenes keep their hash (see schema.ts).
 *
 * Per-track timing is derived from keyframes rather than stored twice:
 * delay = first keyframe time, duration = last - first. Editing rewrites
 * keyframe times proportionally, so every existing consumer (sampling,
 * semantic checks, caps) sees the new timing with no schema change.
 */

export const TRACK_MIN_DURATION_SECONDS = 0.1;
export const SCENE_MIN_DURATION_SECONDS = 0.5;
export const SCENE_MAX_DURATION_SECONDS = 120;

const roundMs = (seconds: number): number => Math.round(seconds * 1000) / 1000;
const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function timelineTempo(timeline: Timeline): number {
  return timeline.tempo ?? TEMPO_DEFAULT;
}

/** Playback length in seconds: how long the viewer/export actually runs. */
export function effectiveDurationSeconds(scene: Scene): number {
  return scene.timeline.duration / timelineTempo(scene.timeline);
}

/** Scene-time instant shown at a playback-time instant. */
export function playbackToSceneSeconds(scene: Scene, playbackSeconds: number): number {
  return playbackSeconds * timelineTempo(scene.timeline);
}

/** Scene with a new tempo; tempo 1 removes the key (hash-stable default). */
export function withTempo(scene: Scene, tempo: number): Scene {
  const clamped = roundMs(clamp(tempo, TEMPO_MIN, TEMPO_MAX));
  const { tempo: _previous, ...rest } = scene.timeline;
  const timeline: Timeline = clamped === TEMPO_DEFAULT ? rest : { ...rest, tempo: clamped };
  return { ...scene, timeline };
}

/**
 * Scene stretched to a new scene-time duration: keyframe times scale
 * proportionally so tracks keep their relative placement and stay
 * inside the timeline.
 */
export function withSceneDuration(scene: Scene, durationSeconds: number): Scene {
  const duration = roundMs(
    clamp(durationSeconds, SCENE_MIN_DURATION_SECONDS, SCENE_MAX_DURATION_SECONDS),
  );
  const scale = duration / scene.timeline.duration;
  const tracks = scene.timeline.tracks.map((track) => ({
    ...track,
    keyframes: track.keyframes.map((kf) => ({ ...kf, time: roundMs(kf.time * scale) })),
  }));
  return { ...scene, timeline: { ...scene.timeline, duration, tracks } };
}

export interface TrackTiming {
  readonly delaySeconds: number;
  readonly durationSeconds: number;
  /** Easing of the destination (last) keyframe — the segment convention. */
  readonly easing: Easing;
}

export function trackTiming(track: Track): TrackTiming {
  const times = track.keyframes.map((kf) => kf.time);
  const first = Math.min(...times);
  const last = Math.max(...times);
  const destination = track.keyframes.reduce((a, b) => (b.time >= a.time ? b : a));
  return { delaySeconds: first, durationSeconds: last - first, easing: destination.easing };
}

export interface TrackTimingEdit {
  readonly delaySeconds?: number;
  readonly durationSeconds?: number;
  readonly easing?: Easing;
}

/**
 * Track retimed to the requested delay/duration/easing by rewriting
 * keyframe times. Clamped to fit inside the scene duration so the
 * result always validates. A single-keyframe track has no span to
 * stretch: duration edits are a no-op for it (delay/easing still apply).
 */
export function withTrackTiming(scene: Scene, trackId: string, edit: TrackTimingEdit): Scene {
  const tracks = scene.timeline.tracks.map((track) =>
    track.id === trackId ? retimeTrack(track, edit, scene.timeline.duration) : track,
  );
  return { ...scene, timeline: { ...scene.timeline, tracks } };
}

function retimeTrack(track: Track, edit: TrackTimingEdit, sceneDuration: number): Track {
  const current = trackTiming(track);
  const duration = clamp(
    edit.durationSeconds ?? current.durationSeconds,
    current.durationSeconds === 0 ? 0 : TRACK_MIN_DURATION_SECONDS,
    sceneDuration,
  );
  const delay = clamp(edit.delaySeconds ?? current.delaySeconds, 0, sceneDuration - duration);
  const scale = current.durationSeconds === 0 ? 0 : duration / current.durationSeconds;
  return {
    ...track,
    keyframes: track.keyframes.map((kf) => ({
      ...kf,
      time: roundMs(delay + (kf.time - current.delaySeconds) * scale),
      ...(edit.easing === undefined ? {} : { easing: edit.easing }),
    })),
  };
}

/**
 * Prompt guidance for movement times. The LLM prompt lives in
 * packages/llm (pipeline), so this constant is exported for the
 * coordinator to inject there; keep it in sync with the schema above.
 */
export const MOVEMENT_TIME_GUIDANCE = [
  "Movement times: vary each track's duration by importance — hero motion 1.2-2.5s, supporting fades/sweeps 0.4-0.9s, accents 0.15-0.35s; never give every track the same duration.",
  "Stagger entrances: offset track start times (first keyframe time) by 0.1-0.4s so elements arrive in reading order instead of all at once, and leave 0.5-1s of hold at the end of timeline.duration.",
  "Pick easing per motion: easeOut for entrances, easeIn for exits, easeInOut/smoothstep for moves and sweeps, linear only for constant-rate motion (rotation, scrolling), step only for discrete jumps.",
  "timeline.tempo is an optional playback speed multiplier (0.25-2, default 1): set it below 1 for dense proofs the viewer must follow, above 1 for simple loops; keyframe times stay in scene seconds regardless of tempo.",
].join(" ");
