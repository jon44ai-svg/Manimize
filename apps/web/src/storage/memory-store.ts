import type { ChatProject, ProjectStore } from "./types.js";

/** In-memory project store: Node/tests and the no-IndexedDB fallback. */

export function byUpdatedAtDescending(a: ChatProject, b: ChatProject): number {
  return a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0;
}

export function createMemoryProjectStore(): ProjectStore {
  const projects = new Map<string, ChatProject>();
  return {
    list: () =>
      Promise.resolve(
        [...projects.values()].map((p) => structuredClone(p)).sort(byUpdatedAtDescending),
      ),
    get: (id) => {
      const project = projects.get(id);
      return Promise.resolve(project === undefined ? null : structuredClone(project));
    },
    save: (project) => {
      projects.set(project.id, structuredClone(project));
      return Promise.resolve();
    },
    delete: (id) => {
      projects.delete(id);
      return Promise.resolve();
    },
  };
}
