import type { DecisionLogEntry, DecisionPoint } from "@manimize/llm";
import { DECISION_TURN_GAP_MS } from "../config";

/**
 * Inspector derivations: turn grouping + top-choice summary.
 *
 * DecisionLogEntry has a timestamp and point id but no turn id, so entries
 * are grouped by proximity: a gap over DECISION_TURN_GAP_MS between
 * consecutive entries starts a new turn, and so does a repeated
 * turn-opening point (injection guard / intent routing run once per turn),
 * which catches fast back-to-back generations. Groups are returned newest
 * turn first; entries inside a group stay chronological.
 */
export interface DecisionTurnGroup {
  readonly id: string;
  readonly startedAt: string;
  readonly entries: readonly DecisionLogEntry[];
  readonly modelCount: number;
  readonly heuristicCount: number;
}

const TURN_OPENING_POINTS: ReadonlySet<DecisionPoint> = new Set([
  "injection-guard",
  "intent-routing",
]);

const POINT_LABELS: Readonly<Record<DecisionPoint, string>> = {
  "injection-guard": "Injection guard",
  "intent-routing": "Intent routing",
  "template-ranking": "Template ranking",
  "repair-triage": "Repair triage",
  "quality-gate": "Quality gate",
};

export function decisionPointLabel(point: DecisionPoint): string {
  return POINT_LABELS[point];
}

function startsNewTurn(
  previous: DecisionLogEntry,
  entry: DecisionLogEntry,
  current: readonly DecisionLogEntry[],
): boolean {
  const gapMs = Date.parse(entry.at) - Date.parse(previous.at);
  if (Number.isFinite(gapMs) && gapMs > DECISION_TURN_GAP_MS) return true;
  return (
    TURN_OPENING_POINTS.has(entry.point) &&
    current.some((candidate) => candidate.point === entry.point)
  );
}

export function groupDecisionLog(
  entries: readonly DecisionLogEntry[],
): readonly DecisionTurnGroup[] {
  const groups: DecisionLogEntry[][] = [];
  for (const entry of entries) {
    const current = groups[groups.length - 1];
    const previous = current?.[current.length - 1];
    if (
      current === undefined ||
      previous === undefined ||
      startsNewTurn(previous, entry, current)
    ) {
      groups.push([entry]);
    } else {
      current.push(entry);
    }
  }
  return groups
    .map((group, index) => ({
      id: `turn-${index}`,
      startedAt: group[0]?.at ?? "",
      entries: group,
      modelCount: group.filter((entry) => entry.source === "jev").length,
      heuristicCount: group.filter((entry) => entry.source === "fallback").length,
    }))
    .reverse();
}

export interface TopChoice {
  readonly label: string;
  readonly probability: number;
}

/**
 * Highest-probability label, or null when there is no usable distribution
 * (empty, or all zeros — the "0% bars" Jo saw for heuristic entries).
 */
export function topChoice(probabilities: Readonly<Record<string, number>>): TopChoice | null {
  let best: TopChoice | null = null;
  for (const [label, probability] of Object.entries(probabilities)) {
    if (probability > 0 && (best === null || probability > best.probability)) {
      best = { label, probability };
    }
  }
  return best;
}

/** Distribution sorted for display, dropping zero entries. */
export function sortedDistribution(
  probabilities: Readonly<Record<string, number>>,
): readonly TopChoice[] {
  return Object.entries(probabilities)
    .filter(([, probability]) => probability > 0)
    .map(([label, probability]) => ({ label, probability }))
    .sort((a, b) => b.probability - a.probability);
}

/** Plain-language decision mode derived from the log when no prop is given. */
export function decisionModeFromLog(entries: readonly DecisionLogEntry[]): string {
  if (entries.length === 0) return "No decisions yet";
  return entries.some((entry) => entry.source === "jev")
    ? "Decision model (Jev)"
    : "Heuristic fallback (no decision model configured)";
}
