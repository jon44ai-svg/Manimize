import { byUpdatedAtDescending, createMemoryProjectStore } from "./memory-store.js";
import { parseProject } from "./parse.js";
import type { ChatProject, ProjectStore } from "./types.js";

export type { ProjectStore } from "./types.js";

/**
 * Project persistence: IndexedDB in the browser (hand-rolled promise
 * wrapper, no dependencies), in-memory fallback when IndexedDB is
 * unavailable (Node/tests, blocked storage). Reads are validated through
 * parseProject; corrupt records are skipped, never thrown at the UI.
 */

const DATABASE_NAME = "manimize";
const DATABASE_VERSION = 1;
const OBJECT_STORE = "projects";

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  const request = factory.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    if (!database.objectStoreNames.contains(OBJECT_STORE)) {
      database.createObjectStore(OBJECT_STORE, { keyPath: "id" });
    }
  };
  return requestResult(request);
}

export function createIndexedDbProjectStore(factory: IDBFactory): ProjectStore {
  let databasePromise: Promise<IDBDatabase> | null = null;
  const database = (): Promise<IDBDatabase> => {
    databasePromise ??= openDatabase(factory);
    return databasePromise;
  };

  async function run<T>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await database();
    const transaction = db.transaction(OBJECT_STORE, mode);
    const done = transactionDone(transaction);
    try {
      const result = await requestResult(operation(transaction.objectStore(OBJECT_STORE)));
      await done;
      return result;
    } catch (error) {
      done.catch(() => undefined);
      throw error;
    }
  }

  return {
    async list() {
      const request: (store: IDBObjectStore) => IDBRequest<unknown[]> = (store) => store.getAll();
      const records = await run("readonly", request);
      const projects: ChatProject[] = [];
      for (const record of records) {
        const project = parseProject(record);
        if (project !== null) projects.push(project);
      }
      return projects.sort(byUpdatedAtDescending);
    },
    async get(id) {
      const request: (store: IDBObjectStore) => IDBRequest<unknown> = (store) => store.get(id);
      return parseProject(await run("readonly", request));
    },
    async save(project) {
      await run("readwrite", (store) => store.put(project));
    },
    async delete(id) {
      await run("readwrite", (store) => store.delete(id));
    },
  };
}

function defaultFactory(): IDBFactory | null {
  try {
    return typeof indexedDB === "undefined" ? null : indexedDB;
  } catch {
    return null;
  }
}

/**
 * IndexedDB when available and openable, else in-memory. The choice is
 * made once, on first use; a failed open (e.g. blocked storage) falls
 * back instead of failing every operation.
 */
export function createProjectStore(factory: IDBFactory | null = defaultFactory()): ProjectStore {
  if (factory === null) return createMemoryProjectStore();
  const indexedDbStore = createIndexedDbProjectStore(factory);
  let resolved: Promise<ProjectStore> | null = null;
  const resolve = (): Promise<ProjectStore> => {
    resolved ??= indexedDbStore
      .list()
      .then((): ProjectStore => indexedDbStore)
      .catch((): ProjectStore => createMemoryProjectStore());
    return resolved;
  };
  return {
    list: async () => (await resolve()).list(),
    get: async (id) => (await resolve()).get(id),
    save: async (project) => (await resolve()).save(project),
    delete: async (id) => (await resolve()).delete(id),
  };
}

/** App-wide project store. */
export const projectStore: ProjectStore = createProjectStore();

export { createMemoryProjectStore } from "./memory-store.js";
