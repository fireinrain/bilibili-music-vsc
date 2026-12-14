import type { FavoriteCollection, PlayHistoryEntry, PlayableItem } from './models';

export function upsertFavorite(items: readonly PlayableItem[], item: PlayableItem): PlayableItem[] {
  const index = items.findIndex((entry) => entry.id === item.id);
  if (index < 0) {
    return [...items, item];
  }
  const next = [...items];
  next[index] = item;
  return next;
}

export function removeFavorite(items: readonly PlayableItem[], id: string): PlayableItem[] {
  return items.filter((entry) => entry.id !== id);
}

export function appendHistory(
  history: readonly PlayHistoryEntry[],
  entry: PlayHistoryEntry,
  maxItems: number,
): PlayHistoryEntry[] {
  const limit = Math.max(0, Math.floor(maxItems));
  if (limit === 0) {
    return [];
  }
  return [entry, ...history].slice(0, limit);
}

/** Keeps only collections mirrored from a Bilibili folder. */
export function remoteOnlyCollections(
  collections: readonly FavoriteCollection[],
): FavoriteCollection[] {
  return collections.filter((collection) => collection.remoteMediaId !== undefined);
}

/** Most recent entry per track, preserving recency order. */
export function recentUnique(history: readonly PlayHistoryEntry[]): PlayHistoryEntry[] {
  const seen = new Set<string>();
  const result: PlayHistoryEntry[] = [];
  for (const entry of history) {
    if (seen.has(entry.itemId)) {
      continue;
    }
    seen.add(entry.itemId);
    result.push(entry);
  }
  return result;
}
