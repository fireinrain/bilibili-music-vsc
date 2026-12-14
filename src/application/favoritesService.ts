import { randomUUID } from 'node:crypto';
import { PlayerError } from '../domain/errors';
import { parseClockDuration } from '../domain/format';
import { upsertFavorite } from '../domain/library';
import type { CollectionKind, FavoriteCollection, PlayableItem, SearchResultItem } from '../domain/models';
import type { FavoriteFolder } from '../providers/mediaProvider';
import type { PersistedPlayerState } from '../storage/schema';

export interface FavoritesStateSource {
  snapshot: PersistedPlayerState;
  update(mutator: (current: PersistedPlayerState) => PersistedPlayerState): PersistedPlayerState;
}

export interface RemoteFavoritesProvider {
  favoriteFolders(userMid: number, signal?: AbortSignal): Promise<FavoriteFolder[]>;
  favoriteItems(
    mediaId: number,
    page: number,
    signal?: AbortSignal,
  ): Promise<{ items: SearchResultItem[]; page: number; hasMore: boolean }>;
}

export interface FavoriteSyncResult {
  collectionId: string;
  added: number;
  total: number;
  pages: number;
  skipped: boolean;
}

export interface FavoritesServiceOptions {
  source: FavoritesStateSource;
  onChange?: (collections: readonly FavoriteCollection[]) => void;
  now?: () => number;
  remoteTtlMs?: number;
  maxPages?: number;
  newId?: () => string;
}

/** The subset of a Bilibili card needed to build a playable item. */
export interface PlayableSummary {
  aid: number;
  bvid: string;
  title: string;
  author: string;
  coverUrl?: string;
  durationText: string;
  favoriteTime?: number;
}

function toEpochMs(value: number | undefined): number | undefined {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return value > 1e12 ? value : value * 1000;
}

export function toPlayableItem(item: PlayableSummary, addedAt: number): PlayableItem {
  const id = item.bvid ? `bvid:${item.bvid}` : `aid:${item.aid}`;
  const playable: PlayableItem = {
    id,
    aid: item.aid,
    bvid: item.bvid,
    title: item.title,
    author: item.author,
    kind: 'music',
    canonicalUrl: `https://www.bilibili.com/video/${item.bvid || `av${item.aid}`}`,
    addedAt: toEpochMs(item.favoriteTime) ?? addedAt,
  };
  if (item.coverUrl) {
    playable.coverUrl = item.coverUrl;
  }
  const duration = parseClockDuration(item.durationText);
  if (duration !== null) {
    playable.durationSeconds = duration;
  }
  return playable;
}

/** Local favorite collections plus an incremental merge from Bilibili folders. */
export class FavoritesService {
  private readonly source: FavoritesStateSource;
  private readonly onChange: ((collections: readonly FavoriteCollection[]) => void) | undefined;
  private readonly now: () => number;
  private readonly remoteTtlMs: number;
  private readonly maxPages: number;
  private readonly newId: () => string;

  constructor(options: FavoritesServiceOptions) {
    this.source = options.source;
    this.onChange = options.onChange;
    this.now = options.now ?? (() => Date.now());
    this.remoteTtlMs = Math.max(0, options.remoteTtlMs ?? 5 * 60_000);
    this.maxPages = Math.max(1, options.maxPages ?? 50);
    this.newId = options.newId ?? (() => randomUUID());
  }

  get collections(): readonly FavoriteCollection[] {
    return this.source.snapshot.favorites;
  }

  find(collectionId: string): FavoriteCollection | undefined {
    return this.collections.find((collection) => collection.id === collectionId);
  }

  isFavorite(item: { aid: number; bvid: string }): boolean {
    return this.collections.some((collection) =>
      collection.items.some(
        (entry) =>
          (item.bvid !== '' && entry.bvid === item.bvid) ||
          (item.aid > 0 && entry.aid === item.aid),
      ),
    );
  }

  create(name: string, kind: CollectionKind = 'music'): FavoriteCollection {
    const timestamp = this.now();
    const collection: FavoriteCollection = {
      id: this.newId(),
      name: name.trim() || '新收藏夹',
      kind,
      items: [],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.saveCollections([...this.collections, collection]);
    return collection;
  }

  remove(collectionId: string): boolean {
    if (!this.find(collectionId)) {
      return false;
    }
    this.saveCollections(this.collections.filter((collection) => collection.id !== collectionId));
    return true;
  }

  rename(collectionId: string, name: string): boolean {
    const collection = this.find(collectionId);
    const trimmed = name.trim();
    if (!collection || !trimmed) {
      return false;
    }
    this.replace({ ...collection, name: trimmed, updatedAt: this.now() });
    return true;
  }

  linkRemote(collectionId: string, mediaId: number): boolean {
    const collection = this.find(collectionId);
    if (!collection || mediaId <= 0) {
      return false;
    }
    this.replace({ ...collection, remoteMediaId: mediaId, updatedAt: this.now() });
    return true;
  }

  addItem(collectionId: string, item: PlayableItem): boolean {
    const collection = this.find(collectionId);
    if (!collection || collection.items.some((entry) => entry.id === item.id)) {
      return false;
    }
    this.replace({
      ...collection,
      items: upsertFavorite(collection.items, item),
      updatedAt: this.now(),
    });
    return true;
  }

  /** Adds many items with a single persistence write; returns the number added. */
  addItems(collectionId: string, items: readonly PlayableItem[]): number {
    const collection = this.find(collectionId);
    if (!collection) {
      return 0;
    }
    const existing = new Set(collection.items.map((entry) => entry.id));
    const nextItems = [...collection.items];
    for (const item of items) {
      if (existing.has(item.id)) {
        continue;
      }
      existing.add(item.id);
      nextItems.push(item);
    }
    const added = nextItems.length - collection.items.length;
    if (added > 0) {
      this.replace({ ...collection, items: nextItems, updatedAt: this.now() });
    }
    return added;
  }

  removeItem(collectionId: string, itemId: string): boolean {
    const collection = this.find(collectionId);
    if (!collection || !collection.items.some((entry) => entry.id === itemId)) {
      return false;
    }
    this.replace({
      ...collection,
      items: collection.items.filter((entry) => entry.id !== itemId),
      updatedAt: this.now(),
    });
    return true;
  }

  /**
   * Pulls every page of a Bilibili favorite folder and merges it into the
   * local collection. The local state is written only after all pages succeed.
   */
  async syncRemote(
    collectionId: string,
    userMid: number,
    provider: RemoteFavoritesProvider,
    options: { force?: boolean; signal?: AbortSignal } = {},
  ): Promise<FavoriteSyncResult> {
    const collection = this.find(collectionId);
    if (!collection || collection.remoteMediaId === undefined) {
      throw new PlayerError('INVALID_INPUT', '收藏夹未关联 B 站收藏夹。');
    }
    if (userMid <= 0) {
      throw new PlayerError('LOGIN_REQUIRED', '需要登录后才能同步 B 站收藏夹。');
    }
    const timestamp = this.now();
    if (
      !options.force &&
      collection.lastSyncedAt !== undefined &&
      timestamp - collection.lastSyncedAt <= this.remoteTtlMs
    ) {
      return {
        collectionId,
        added: 0,
        total: collection.items.length,
        pages: 0,
        skipped: true,
      };
    }

    const merged = new Map(collection.items.map((item) => [item.id, item]));
    let added = 0;
    let pages = 0;
    let page = 1;
    for (;;) {
      if (options.signal?.aborted) {
        throw new PlayerError('PLAYBACK_ABORTED', '收藏夹同步已取消。');
      }
      const result = await provider.favoriteItems(collection.remoteMediaId, page, options.signal);
      pages += 1;
      for (const item of result.items) {
        const playable = toPlayableItem(item, timestamp);
        if (!merged.has(playable.id)) {
          merged.set(playable.id, playable);
          added += 1;
        }
      }
      if (!result.hasMore || pages >= this.maxPages) {
        break;
      }
      page += 1;
    }

    const next: FavoriteCollection = {
      ...collection,
      items: [...merged.values()].sort((a, b) => b.addedAt - a.addedAt),
      lastSyncedAt: timestamp,
      updatedAt: timestamp,
    };
    this.replace(next);
    return { collectionId, added, total: next.items.length, pages, skipped: false };
  }

  private replace(next: FavoriteCollection): void {
    this.saveCollections(
      this.collections.map((collection) => (collection.id === next.id ? next : collection)),
    );
  }

  private saveCollections(collections: FavoriteCollection[]): void {
    this.source.update((state) => ({ ...state, favorites: collections }));
    this.onChange?.(collections);
  }
}
