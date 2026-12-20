/**
 * Open WebUI-style conversation metadata (pin, custom title, message
 * ratings) as a localStorage sidecar keyed by conversation id. The
 * persisted project snapshot (projectTransfer/storage, other streams)
 * keeps its v1 shape untouched: old saves load with empty meta, and
 * meta for a deleted conversation is dropped by removeConversationMeta.
 * Ratings key by message id, which duplicate copies preserve.
 */

export type MessageRating = "up" | "down";

export interface ConversationMeta {
  readonly pinned: boolean;
  readonly customTitle: string | null;
  readonly ratings: Readonly<Record<string, MessageRating>>;
}

export type ConversationMetaMap = Readonly<Record<string, ConversationMeta>>;

const EMPTY_META: ConversationMetaMap = {};
const META_STORAGE_KEY = "manimize.conversation-meta.v1";
const EMPTY_ENTRY: ConversationMeta = { pinned: false, customTitle: null, ratings: {} };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseEntry(value: unknown): ConversationMeta {
  if (!isRecord(value)) return EMPTY_ENTRY;
  const ratings: Record<string, MessageRating> = {};
  if (isRecord(value["ratings"])) {
    for (const [messageId, rating] of Object.entries(value["ratings"])) {
      if (rating === "up" || rating === "down") ratings[messageId] = rating;
    }
  }
  const title = value["customTitle"];
  return {
    pinned: value["pinned"] === true,
    customTitle: typeof title === "string" && title.trim().length > 0 ? title : null,
    ratings,
  };
}

/** Tolerant parse: any older/garbage shape degrades to empty meta. */
export function parseConversationMeta(raw: unknown): ConversationMetaMap {
  if (!isRecord(raw) || !isRecord(raw["byId"])) return EMPTY_META;
  const byId: Record<string, ConversationMeta> = {};
  for (const [id, entry] of Object.entries(raw["byId"])) byId[id] = parseEntry(entry);
  return byId;
}

export interface MetaStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): MetaStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadConversationMeta(
  storage: MetaStorage | null = browserStorage(),
): ConversationMetaMap {
  if (storage === null) return EMPTY_META;
  try {
    const raw = storage.getItem(META_STORAGE_KEY);
    return raw === null ? EMPTY_META : parseConversationMeta(JSON.parse(raw));
  } catch {
    return EMPTY_META;
  }
}

export function saveConversationMeta(
  meta: ConversationMetaMap,
  storage: MetaStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(META_STORAGE_KEY, JSON.stringify({ version: 1, byId: meta }));
  } catch {
    // Best-effort like drafts/autosave (private mode, quota).
  }
}

export function metaFor(meta: ConversationMetaMap, id: string): ConversationMeta {
  return meta[id] ?? EMPTY_ENTRY;
}

function withEntry(
  meta: ConversationMetaMap,
  id: string,
  patch: Partial<ConversationMeta>,
): ConversationMetaMap {
  return { ...meta, [id]: { ...metaFor(meta, id), ...patch } };
}

export function togglePinned(meta: ConversationMetaMap, id: string): ConversationMetaMap {
  return withEntry(meta, id, { pinned: !metaFor(meta, id).pinned });
}

/** Blank rename clears the custom title (derived title returns). */
export function renameConversation(
  meta: ConversationMetaMap,
  id: string,
  title: string,
): ConversationMetaMap {
  const trimmed = title.trim();
  return withEntry(meta, id, { customTitle: trimmed.length > 0 ? trimmed : null });
}

/** Rating the same way twice clears it (toggle). */
export function rateMessage(
  meta: ConversationMetaMap,
  conversationId: string,
  messageId: string,
  rating: MessageRating,
): ConversationMetaMap {
  const ratings = { ...metaFor(meta, conversationId).ratings };
  if (ratings[messageId] === rating) delete ratings[messageId];
  else ratings[messageId] = rating;
  return withEntry(meta, conversationId, { ratings });
}

/** Meta for a duplicated conversation: copy title, keep ratings, unpinned. */
export function duplicateMeta(
  meta: ConversationMetaMap,
  fromId: string,
  toId: string,
  copyTitle: string,
): ConversationMetaMap {
  const source = metaFor(meta, fromId);
  return withEntry(meta, toId, {
    pinned: false,
    customTitle: copyTitle,
    ratings: { ...source.ratings },
  });
}

export function removeConversationMeta(meta: ConversationMetaMap, id: string): ConversationMetaMap {
  if (meta[id] === undefined) return meta;
  const next = { ...meta };
  delete next[id];
  return next;
}
