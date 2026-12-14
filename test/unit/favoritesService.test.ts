import { describe, expect, it } from 'vitest';
import {
  FavoritesService,
  toPlayableItem,
  type FavoritesStateSource,
  type RemoteFavoritesProvider,
} from '../../src/application/favoritesService';
import type { FavoriteCollection, SearchResultItem } from '../../src/domain/models';
import { defaultPlayerState, type PersistedPlayerState } from '../../src/storage/schema';
import { makeItem } from '../fixtures/factories';

class FakeSource implements FavoritesStateSource {
  snapshot: PersistedPlayerState = defaultPlayerState();
  updates = 0;
  update(mutator: (current: PersistedPlayerState) => PersistedPlayerState): PersistedPlayerState {
    this.snapshot = mutator(this.snapshot);
    this.updates += 1;
    return this.snapshot;
  }
}

function remoteItem(id: number): SearchResultItem {
  return {
    aid: id,
    bvid: `BV${id}`,
    typeId: 193,
    title: `remote ${id}`,
    author: 'UP',
    coverUrl: 'https://i0.hdslb.com/cover.jpg',
    durationText: '03:20',
    playCountText: '1',
    publishTimeText: '0',
    tagText: 'MV',
  };
}

class FakeRemote implements RemoteFavoritesProvider {
  pages: Array<SearchResultItem[]> = [[remoteItem(1)], [remoteItem(2)]];
  calls: number[] = [];
  error: Error | null = null;

  favoriteFolders(): Promise<never[]> {
    return Promise.resolve([]);
  }

  favoriteItems(
    _mediaId: number,
    page: number,
  ): Promise<{ items: SearchResultItem[]; page: number; hasMore: boolean }> {
    this.calls.push(page);
    if (this.error) {
      return Promise.reject(this.error);
    }
    const items = this.pages[page - 1] ?? [];
    return Promise.resolve({ items, page, hasMore: page < this.pages.length });
  }
}

function setup(): {
  source: FakeSource;
  service: FavoritesService;
  changes: FavoriteCollection[][];
  now: { value: number };
} {
  const source = new FakeSource();
  const changes: FavoriteCollection[][] = [];
  const now = { value: 1000 };
  let counter = 0;
  const service = new FavoritesService({
    source,
    now: () => now.value,
    onChange: (collections) => changes.push([...collections]),
    newId: () => `fav-${++counter}`,
  });
  return { source, service, changes, now };
}

describe('toPlayableItem', () => {
  it('maps search results to a playable item', () => {
    const item = toPlayableItem(remoteItem(7), 123);
    expect(item).toMatchObject({
      id: 'bvid:BV7',
      aid: 7,
      bvid: 'BV7',
      title: 'remote 7',
      author: 'UP',
      addedAt: 123,
      durationSeconds: 200,
      canonicalUrl: 'https://www.bilibili.com/video/BV7',
    });
  });
});

describe('FavoritesService', () => {
  it('creates, renames and removes collections', () => {
    const { service, changes } = setup();
    const collection = service.create('  My Music  ');
    expect(collection.name).toBe('My Music');
    expect(service.rename(collection.id, 'Renamed')).toBe(true);
    expect(service.find(collection.id)?.name).toBe('Renamed');
    expect(service.remove(collection.id)).toBe(true);
    expect(service.collections).toEqual([]);
    expect(changes.length).toBe(3);
  });

  it('adds and removes items, rejecting duplicates', () => {
    const { service } = setup();
    const collection = service.create('F');
    const item = makeItem({ id: 'track' });
    expect(service.addItem(collection.id, item)).toBe(true);
    expect(service.addItem(collection.id, item)).toBe(false);
    expect(service.find(collection.id)?.items.map((entry) => entry.id)).toEqual(['track']);
    expect(service.removeItem(collection.id, 'track')).toBe(true);
    expect(service.find(collection.id)?.items).toEqual([]);
  });

  it('adds many items in one write', () => {
    const { service, changes } = setup();
    const collection = service.create('F');
    const before = changes.length;
    const items = [
      makeItem({ id: 'a' }),
      makeItem({ id: 'b' }),
      makeItem({ id: 'a' }),
    ];
    expect(service.addItems(collection.id, items)).toBe(2);
    expect(changes.length).toBe(before + 1);
    expect(service.addItems(collection.id, items)).toBe(0);
    expect(service.addItems('missing', items)).toBe(0);
  });

  it('links a remote folder and merges all pages', async () => {
    const { service, source } = setup();
    const collection = service.create('F');
    service.linkRemote(collection.id, 555);
    service.addItem(collection.id, makeItem({ id: 'local-only' }));
    const remote = new FakeRemote();

    const result = await service.syncRemote(collection.id, 42, remote);
    expect(result).toMatchObject({ added: 2, total: 3, pages: 2, skipped: false });
    expect(remote.calls).toEqual([1, 2]);
    expect(source.snapshot.favorites[0]?.lastSyncedAt).toBe(1000);
    const mergedIds = service.find(collection.id)?.items.map((entry) => entry.id) ?? [];
    expect(mergedIds).toContain('bvid:BV1');
    expect(mergedIds).toContain('local-only');
  });

  it('skips a fresh sync unless forced', async () => {
    const { service, now } = setup();
    const collection = service.create('F');
    service.linkRemote(collection.id, 555);
    const remote = new FakeRemote();

    await service.syncRemote(collection.id, 42, remote);
    const skipped = await service.syncRemote(collection.id, 42, remote);
    expect(skipped.skipped).toBe(true);
    expect(remote.calls).toEqual([1, 2]);

    now.value += 6 * 60_000;
    await service.syncRemote(collection.id, 42, remote);
    expect(remote.calls).toEqual([1, 2, 1, 2]);
  });

  it('keeps local data when the remote request fails', async () => {
    const { service, source } = setup();
    const collection = service.create('F');
    service.linkRemote(collection.id, 555);
    service.addItem(collection.id, makeItem({ id: 'local' }));
    const remote = new FakeRemote();
    remote.pages = [[remoteItem(1)], [remoteItem(2)]];
    remote.error = new Error('offline');

    await expect(service.syncRemote(collection.id, 42, remote)).rejects.toThrow('offline');
    expect(source.snapshot.favorites[0]?.items.map((item) => item.id)).toEqual(['local']);
    expect(source.snapshot.favorites[0]?.lastSyncedAt).toBeUndefined();
  });

  it('requires a linked remote folder', async () => {
    const { service } = setup();
    const collection = service.create('F');
    await expect(service.syncRemote(collection.id, 42, new FakeRemote())).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('honors cancellation', async () => {
    const { service } = setup();
    const collection = service.create('F');
    service.linkRemote(collection.id, 555);
    const controller = new AbortController();
    controller.abort();
    await expect(
      service.syncRemote(collection.id, 42, new FakeRemote(), { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'PLAYBACK_ABORTED' });
  });

  it('matches favorites by bvid or aid regardless of the queue id', () => {
    const { service } = setup();
    const collection = service.create('F');
    service.addItem(collection.id, makeItem({ id: 'bvid:BV1', aid: 7, bvid: 'BV1' }));

    expect(service.isFavorite({ aid: 0, bvid: 'BV1' })).toBe(true);
    expect(service.isFavorite({ aid: 7, bvid: '' })).toBe(true);
    expect(service.isFavorite({ aid: 8, bvid: 'BV8' })).toBe(false);
  });

  it('uses the Bilibili favorite time as addedAt', () => {
    expect(toPlayableItem({ ...remoteItem(7), favoriteTime: 1_700_000_000 }, 123).addedAt).toBe(
      1_700_000_000_000,
    );
    expect(toPlayableItem(remoteItem(7), 123).addedAt).toBe(123);
  });
});
