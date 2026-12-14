import { describe, expect, it } from 'vitest';
import { parsePersistedPlayerState } from '../../src/storage/validation';
import { PLAYER_STATE_SCHEMA_VERSION } from '../../src/storage/schema';
import { makeItem } from '../fixtures/factories';

const item = makeItem({ id: 'track-1', title: 'Song', canonicalUrl: 'https://www.bilibili.com/video/BV1' });

describe('parsePersistedPlayerState', () => {
  it('rejects a mismatched schema version', () => {
    expect(parsePersistedPlayerState({ schemaVersion: 99 })).toBeNull();
  });

  it('rejects non-record values', () => {
    expect(parsePersistedPlayerState(null)).toBeNull();
    expect(parsePersistedPlayerState('nope')).toBeNull();
  });

  it('parses a valid state', () => {
    const parsed = parsePersistedPlayerState({
      schemaVersion: PLAYER_STATE_SCHEMA_VERSION,
      queue: [item],
      currentIndex: 0,
      queueMode: 'shuffle',
      volume: 0.4,
      muted: true,
      speed: 1.5,
      favorites: [],
      history: [],
    });
    expect(parsed?.queue).toHaveLength(1);
    expect(parsed?.queueMode).toBe('shuffle');
    expect(parsed?.volume).toBe(0.4);
    expect(parsed?.speed).toBe(1.5);
    expect(parsed?.muted).toBe(true);
  });

  it('clamps volume, speed and current index', () => {
    const parsed = parsePersistedPlayerState({
      schemaVersion: 1,
      queue: [item],
      currentIndex: 10,
      volume: 5,
      speed: 0,
      queueMode: 'bogus',
    });
    expect(parsed?.volume).toBe(1);
    expect(parsed?.speed).toBe(0.25);
    expect(parsed?.currentIndex).toBe(0);
    expect(parsed?.queueMode).toBe('sequence');
  });

  it('drops invalid queue items and deduplicates ids', () => {
    const parsed = parsePersistedPlayerState({
      schemaVersion: 1,
      queue: [
        item,
        { ...item },
        { id: 'bad', title: 'no canonical url' },
        { id: '', title: 'no id', canonicalUrl: 'https://www.bilibili.com/video/BV2' },
      ],
    });
    expect(parsed?.queue.map((entry) => entry.id)).toEqual(['track-1']);
  });

  it('rejects a non-http canonical URL but drops a bad cover URL', () => {
    const badCanonical = parsePersistedPlayerState({
      schemaVersion: 1,
      queue: [{ ...item, canonicalUrl: 'javascript:alert(1)' }],
    });
    expect(badCanonical?.queue).toEqual([]);

    const badCover = parsePersistedPlayerState({
      schemaVersion: 1,
      queue: [{ ...item, coverUrl: 'javascript:alert(1)' }],
    });
    expect(badCover?.queue[0]?.coverUrl).toBeUndefined();
  });

  it('sanitizes favorites and history', () => {
    const parsed = parsePersistedPlayerState({
      schemaVersion: 1,
      favorites: [
        { id: 'fav-1', name: 'Favorites', items: [item, item] },
        { id: 'fav-1', name: 'Duplicate' },
        { id: '', name: 'Invalid' },
      ],
      history: [
        {
          itemId: 'track-1',
          title: 'Song',
          playedAt: 10,
          bvid: 'BV1',
          aid: 12,
          page: 2,
          pageTitle: '第二集',
          coverUrl: 'https://i0.hdslb.com/x.jpg',
        },
        { title: 'Missing id' },
      ],
    });
    expect(parsed?.favorites).toHaveLength(1);
    expect(parsed?.favorites[0]?.items).toHaveLength(1);
    expect(parsed?.history).toHaveLength(1);
    expect(parsed?.history[0]).toMatchObject({
      author: '未知UP主',
      bvid: 'BV1',
      aid: 12,
      page: 2,
      pageTitle: '第二集',
      coverUrl: 'https://i0.hdslb.com/x.jpg',
    });
  });
});
