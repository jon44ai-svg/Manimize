import { projectStore } from "../storage/index";
import type { ProjectStore } from "../storage/types";
import { accountStores } from "./stores";
import { checkedOutgoingRecord, projectToArtifact, tombstoneArtifact } from "./artifacts";
import type { AccountBackend, AccountSession, ArtifactRecord, SyncReport } from "./types";

/**
 * Artifact sync: last-write-wins by updatedAt, tombstones propagate
 * deletions. Only artifacts move — settings and BYOK keys are not read
 * here at all, and every outgoing record passes the allowlist +
 * forbidden-field check in artifacts.ts before it leaves the device.
 */

export interface SyncDeps {
  readonly backend: AccountBackend;
  readonly projects: ProjectStore;
  readonly loadTombstones: () => Readonly<Record<string, string>>;
  readonly clearTombstone: (artifactId: string) => void;
}

function newerThan(aIso: string, bIso: string): boolean {
  return Date.parse(aIso) > Date.parse(bIso);
}

async function localRecords(deps: SyncDeps): Promise<Map<string, ArtifactRecord>> {
  const records = new Map<string, ArtifactRecord>();
  for (const [id, deletedAt] of Object.entries(deps.loadTombstones())) {
    records.set(id, tombstoneArtifact(id, deletedAt));
  }
  for (const project of await deps.projects.list()) {
    const record = projectToArtifact(project);
    const tombstone = records.get(project.id);
    // A live project newer than its tombstone wins (recreated/restored).
    if (tombstone === undefined || newerThan(record.updatedAt, tombstone.updatedAt)) {
      records.set(project.id, record);
    }
  }
  return records;
}

export async function syncArtifacts(deps: SyncDeps, session: AccountSession): Promise<SyncReport> {
  const [local, remoteList] = await Promise.all([
    localRecords(deps),
    deps.backend.pullArtifacts(session),
  ]);
  const remote = new Map(remoteList.map((record) => [record.artifactId, record]));
  const toPush: ArtifactRecord[] = [];
  let pulled = 0;
  let deletedLocally = 0;
  let unchanged = 0;

  for (const [id, remoteRecord] of remote) {
    const localRecord = local.get(id);
    if (localRecord !== undefined && !newerThan(remoteRecord.updatedAt, localRecord.updatedAt)) {
      if (newerThan(localRecord.updatedAt, remoteRecord.updatedAt)) toPush.push(localRecord);
      else unchanged += 1;
      continue;
    }
    if (remoteRecord.payload === null) {
      await deps.projects.delete(id);
      deletedLocally += 1;
    } else {
      await deps.projects.save(remoteRecord.payload);
      deps.clearTombstone(id);
      pulled += 1;
    }
  }
  for (const [id, localRecord] of local) {
    if (!remote.has(id)) toPush.push(localRecord);
  }
  if (toPush.length > 0) {
    await deps.backend.pushArtifacts(session, toPush.map(checkedOutgoingRecord));
  }
  return { pushed: toPush.length, pulled, deletedLocally, unchanged };
}

/** Refresh an expiring session (real backend only), then sync. */
export async function syncWithFreshSession(
  deps: SyncDeps,
  session: AccountSession,
  demo: boolean,
  refreshSkewMs: number,
): Promise<{ readonly session: AccountSession; readonly report: SyncReport }> {
  let current = session;
  if (!demo && current.expiresAtMs - Date.now() < refreshSkewMs) {
    current = await deps.backend.refresh(current);
  }
  return { session: current, report: await syncArtifacts(deps, current) };
}

/** App wiring: real project store + local tombstones. */
export function appSyncDeps(backend: AccountBackend): SyncDeps {
  return {
    backend,
    projects: projectStore,
    loadTombstones: () => accountStores.loadTombstones(),
    clearTombstone: (id) => accountStores.clearTombstone(id),
  };
}
