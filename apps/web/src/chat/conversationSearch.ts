import { metaFor, type ConversationMetaMap } from "./conversationMeta";
import type { ConversationSummary } from "./types";

/** Conversation list ordering + search (Open WebUI sidebar concepts). */

export function displayTitle(summary: ConversationSummary, meta: ConversationMetaMap): string {
  return metaFor(meta, summary.id).customTitle ?? summary.title;
}

/** Pinned first, then most recently updated (stable within each group). */
export function sortConversations(
  summaries: readonly ConversationSummary[],
  meta: ConversationMetaMap,
): readonly ConversationSummary[] {
  return [...summaries].sort((a, b) => {
    const pinDelta = Number(metaFor(meta, b.id).pinned) - Number(metaFor(meta, a.id).pinned);
    return pinDelta !== 0 ? pinDelta : b.updatedAt.localeCompare(a.updatedAt);
  });
}

/**
 * Search titles (derived + custom) and message text. Every whitespace
 * term must appear somewhere in the haystack, case-insensitively.
 */
export function searchConversations(
  summaries: readonly ConversationSummary[],
  meta: ConversationMetaMap,
  query: string,
  messageTextById: ReadonlyMap<string, string>,
): readonly ConversationSummary[] {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);
  if (terms.length === 0) return summaries;
  return summaries.filter((summary) => {
    const haystack =
      `${displayTitle(summary, meta)} ${summary.title} ${messageTextById.get(summary.id) ?? ""}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
