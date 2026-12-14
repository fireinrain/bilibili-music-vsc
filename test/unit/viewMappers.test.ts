import { describe, expect, it } from 'vitest';
import type { PlayerView } from '../../src/application/playerController';
import type { QueueView } from '../../src/application/queueService';
import {
  toLibraryView,
  toPlaybackStatusView,
  toQueueView,
  toSearchUserView,
  toSearchVideoView,
  toTrackView,
} from '../../src/webview/viewMappers';
import { makeItem } from '../fixtures/factories';

describe('view mappers', () => {
  it('maps a playable item', () => {
    const item = makeItem({
      id: 't1',
      aid: 7,
      bvid: 'BV7',
      title: 'Title',
      songTitle: 'Song',
      artist: 'Artist',
      coverUrl: 'https://cover.example/a.jpg',
      durationSeconds: 120,
      pageTitle: 'P1',
    });
    expect(toTrackView(item)).toEqual({
      id: 't1',
      title: 'Title',
      songTitle: 'Song',
      artist: 'Artist',
      author: 'Uploader',
      coverUrl: 'https://cover.example/a.jpg',
      durationSeconds: 120,
      pageTitle: 'P1',
      kind: 'music',
      aid: 7,
      bvid: 'BV7',
    });
  });

  it('maps cover URLs through an optional proxy', () => {
    const item = makeItem({ coverUrl: 'https://i0.hdslb.com/a.jpg' });
    const mapped = toTrackView(item, { mapCoverUrl: () => 'http://127.0.0.1:1/cover/t' });
    expect(mapped.coverUrl).toBe('http://127.0.0.1:1/cover/t');
    expect(mapped.coverFallbackUrl).toBe('https://i0.hdslb.com/a.jpg');
    expect(toTrackView(item, { mapCoverUrl: () => undefined }).coverUrl).toBeUndefined();
    expect(toTrackView(item).coverUrl).toBe('https://i0.hdslb.com/a.jpg');
  });

  it('maps a queue view', () => {
    const item = makeItem({ id: 't1' });
    const queue: QueueView = {
      items: [item],
      currentIndex: 0,
      currentItem: item,
      mode: 'shuffle',
    };
    expect(toQueueView(queue)).toMatchObject({
      currentIndex: 0,
      currentItemId: 't1',
      mode: 'shuffle',
    });
    expect(toQueueView(queue).items).toHaveLength(1);
  });

  it('maps playback status', () => {
    const view = {
      status: 'playing',
      queue: { items: [], currentIndex: null, currentItem: null, mode: 'sequence' },
      volume: 0.5,
      muted: true,
      speed: 1.5,
      positionSeconds: 12,
      durationSeconds: 100,
      canSeek: true,
      errorMessage: null,
    } satisfies PlayerView;
    expect(toPlaybackStatusView(view)).toEqual({
      status: 'playing',
      positionSeconds: 12,
      durationSeconds: 100,
      volume: 0.5,
      muted: true,
      speed: 1.5,
      canSeek: true,
      isFavorite: false,
    });
    expect(toPlaybackStatusView(view, true).isFavorite).toBe(true);
    expect(toPlaybackStatusView({ ...view, errorMessage: 'boom' }).errorMessage).toBe('boom');
  });

  it('maps library collections and recent history', () => {
    const view = toLibraryView(
      [
        {
          id: 'f1',
          name: 'Favorites',
          kind: 'music',
          items: [makeItem()],
          createdAt: 1,
          updatedAt: 2,
          remoteMediaId: 9,
          lastSyncedAt: 3,
        },
      ],
      [
        {
          itemId: 't1',
          title: 'Song',
          artist: 'Artist',
          author: 'UP',
          playedAt: 10,
          completed: false,
          bvid: 'BV1',
          aid: 1,
          page: 2,
          pageTitle: 'Main',
          coverUrl: 'https://c.example/x.jpg',
        },
        { itemId: 't1', title: 'Duplicate', author: 'UP', playedAt: 9, completed: false },
      ],
    );
    expect(view.collections[0]).toEqual({
      id: 'f1',
      name: 'Favorites',
      kind: 'music',
      count: 1,
      remoteMediaId: 9,
      lastSyncedAt: 3,
    });
    expect(view.history).toEqual([
      {
        itemId: 't1',
        title: 'Song',
        artist: 'Artist',
        author: 'UP',
        playedAt: 10,
        bvid: 'BV1',
        aid: 1,
        page: 2,
        pageTitle: 'Main',
        coverUrl: 'https://c.example/x.jpg',
      },
    ]);
  });

  it('maps search cards', () => {
    expect(
      toSearchVideoView({
        aid: 1,
        bvid: 'BV1',
        typeId: 193,
        title: 'T',
        author: 'UP',
        coverUrl: 'https://c.example/x.jpg',
        durationText: '01:00',
        playCountText: '1',
        publishTimeText: '0',
        tagText: 'MV',
      }),
    ).toEqual({
      aid: 1,
      bvid: 'BV1',
      title: 'T',
      author: 'UP',
      coverUrl: 'https://c.example/x.jpg',
      durationText: '01:00',
    });

    expect(
      toSearchUserView({
        mid: 7,
        name: 'Alice',
        avatarUrl: 'https://a.example/x.jpg',
        fansText: '1',
        videosText: '2',
        sign: 'hi',
      }),
    ).toEqual({ mid: 7, name: 'Alice', avatarUrl: 'https://a.example/x.jpg', sign: 'hi' });
  });
});
