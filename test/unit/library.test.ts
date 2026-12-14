import { describe, expect, it } from 'vitest';
import {
  appendHistory,
  recentUnique,
  remoteOnlyCollections,
  removeFavorite,
  upsertFavorite,
} from '../../src/domain/library';
import type { PlayHistoryEntry } from '../../src/domain/models';
import { makeItem } from '../fixtures/factories';

function historyEntry(itemId: string, playedAt: number): PlayHistoryEntry {
  return { itemId, title: itemId, author: 'Uploader', playedAt, completed: true };
}

describe('library helpers', () => {
  it('appends new favorites', () => {
    const a = makeItem();
    const b = makeItem();
    expect(upsertFavorite([a], b).map((item) => item.id)).toEqual([a.id, b.id]);
  });

  it('replaces an existing favorite in place', () => {
    const a = makeItem();
    const updated = { ...a, title: 'Updated' };
    const result = upsertFavorite([a], updated);
    expect(result).toHaveLength(1);
    expect(result[0]?.title).toBe('Updated');
  });

  it('removes favorites by id', () => {
    const a = makeItem();
    const b = makeItem();
    expect(removeFavorite([a, b], a.id).map((item) => item.id)).toEqual([b.id]);
  });

  it('caps history to the configured maximum', () => {
    const history = appendHistory([], historyEntry('a', 1), 2);
    const next = appendHistory(history, historyEntry('b', 2), 2);
    const capped = appendHistory(next, historyEntry('c', 3), 2);
    expect(capped.map((entry) => entry.itemId)).toEqual(['c', 'b']);
  });

  it('returns no history when the limit is zero', () => {
    expect(appendHistory([historyEntry('a', 1)], historyEntry('b', 2), 0)).toEqual([]);
  });

  it('deduplicates recent entries by track', () => {
    const history = [
      historyEntry('a', 3),
      historyEntry('b', 2),
      historyEntry('a', 1),
    ];
    expect(recentUnique(history).map((entry) => entry.itemId)).toEqual(['a', 'b']);
  });

  it('keeps only remote-linked collections', () => {
    const base = {
      kind: 'music' as const,
      items: [],
      createdAt: 1,
      updatedAt: 2,
    };
    const collections = [
      { ...base, id: 'local', name: 'Local' },
      { ...base, id: 'remote', name: 'Remote', remoteMediaId: 9 },
    ];
    expect(remoteOnlyCollections(collections).map((entry) => entry.id)).toEqual(['remote']);
  });
});
