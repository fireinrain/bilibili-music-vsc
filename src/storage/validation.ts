import type {
  CollectionKind,
  FavoriteCollection,
  PlayHistoryEntry,
  PlayableItem,
  QueueMode,
} from '../domain/models';
import {
  PLAYER_STATE_LIMITS,
  PLAYER_STATE_SCHEMA_VERSION,
  type PersistedPlayerState,
} from './schema';

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(record: JsonRecord, key: string, maxLength: number): string | undefined {
  const value = record[key];
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return trimmed.slice(0, maxLength);
}

function readText(record: JsonRecord, key: string, maxLength: number): string {
  return readString(record, key, maxLength) ?? '';
}

function readNumber(record: JsonRecord, key: string): number | undefined {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readNonNegativeInt(record: JsonRecord, key: string): number | undefined {
  const value = readNumber(record, key);
  if (value === undefined || value < 0) {
    return undefined;
  }
  return Math.floor(value);
}

function readPositiveInt(record: JsonRecord, key: string): number | undefined {
  const value = readNonNegativeInt(record, key);
  return value !== undefined && value > 0 ? value : undefined;
}

function readBoolean(record: JsonRecord, key: string): boolean | undefined {
  const value = record[key];
  return typeof value === 'boolean' ? value : undefined;
}

function readArray(record: JsonRecord, key: string): unknown[] {
  const value = record[key];
  return Array.isArray(value) ? value : [];
}

function readSafeUrl(record: JsonRecord, key: string): string | undefined {
  const value = readString(record, key, PLAYER_STATE_LIMITS.longText);
  if (!value) {
    return undefined;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function readCollectionKind(record: JsonRecord): CollectionKind {
  return record.kind === 'spoken' ? 'spoken' : 'music';
}

function readQueueMode(record: JsonRecord, key: string): QueueMode | undefined {
  const value = record[key];
  return value === 'sequence' || value === 'singleRepeat' || value === 'shuffle' ? value : undefined;
}

export function parsePlayableItem(value: unknown): PlayableItem | null {
  if (!isRecord(value)) {
    return null;
  }
  const id = readString(value, 'id', PLAYER_STATE_LIMITS.shortText);
  const title = readString(value, 'title', PLAYER_STATE_LIMITS.longText);
  if (!id || !title) {
    return null;
  }

  const canonicalUrl = readSafeUrl(value, 'canonicalUrl');
  if (!canonicalUrl) {
    return null;
  }

  const item: PlayableItem = {
    id,
    aid: readNonNegativeInt(value, 'aid') ?? 0,
    bvid: readText(value, 'bvid', 32),
    title,
    author: readText(value, 'author', PLAYER_STATE_LIMITS.shortText) || '未知UP主',
    kind: readCollectionKind(value),
    canonicalUrl,
    addedAt: readNonNegativeInt(value, 'addedAt') ?? 0,
  };

  const cid = readPositiveInt(value, 'cid');
  if (cid !== undefined) {
    item.cid = cid;
  }
  const page = readPositiveInt(value, 'page');
  if (page !== undefined) {
    item.page = page;
  }
  const pageTitle = readString(value, 'pageTitle', PLAYER_STATE_LIMITS.shortText);
  if (pageTitle) {
    item.pageTitle = pageTitle;
  }
  const songTitle = readString(value, 'songTitle', PLAYER_STATE_LIMITS.shortText);
  if (songTitle) {
    item.songTitle = songTitle;
  }
  const artist = readString(value, 'artist', PLAYER_STATE_LIMITS.shortText);
  if (artist) {
    item.artist = artist;
  }
  const coverUrl = readSafeUrl(value, 'coverUrl');
  if (coverUrl) {
    item.coverUrl = coverUrl;
  }
  const durationSeconds = readNonNegativeInt(value, 'durationSeconds');
  if (durationSeconds !== undefined) {
    item.durationSeconds = durationSeconds;
  }

  return item;
}

export function parseFavoriteCollection(value: unknown): FavoriteCollection | null {
  if (!isRecord(value)) {
    return null;
  }
  const id = readString(value, 'id', PLAYER_STATE_LIMITS.shortText);
  const name = readString(value, 'name', PLAYER_STATE_LIMITS.shortText);
  if (!id || !name) {
    return null;
  }

  const items: PlayableItem[] = [];
  const seen = new Set<string>();
  for (const rawItem of readArray(value, 'items')) {
    if (items.length >= PLAYER_STATE_LIMITS.favoriteItems) {
      break;
    }
    const item = parsePlayableItem(rawItem);
    if (item && !seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
  }

  const collection: FavoriteCollection = {
    id,
    name,
    kind: readCollectionKind(value),
    items,
    createdAt: readNonNegativeInt(value, 'createdAt') ?? 0,
    updatedAt: readNonNegativeInt(value, 'updatedAt') ?? 0,
  };
  const remoteMediaId = readPositiveInt(value, 'remoteMediaId');
  if (remoteMediaId !== undefined) {
    collection.remoteMediaId = remoteMediaId;
  }
  const lastSyncedAt = readNonNegativeInt(value, 'lastSyncedAt');
  if (lastSyncedAt !== undefined) {
    collection.lastSyncedAt = lastSyncedAt;
  }
  return collection;
}

export function parseHistoryEntry(value: unknown): PlayHistoryEntry | null {
  if (!isRecord(value)) {
    return null;
  }
  const itemId = readString(value, 'itemId', PLAYER_STATE_LIMITS.shortText);
  if (!itemId) {
    return null;
  }
  const entry: PlayHistoryEntry = {
    itemId,
    title: readText(value, 'title', PLAYER_STATE_LIMITS.longText) || itemId,
    author: readText(value, 'author', PLAYER_STATE_LIMITS.shortText) || '未知UP主',
    playedAt: readNonNegativeInt(value, 'playedAt') ?? 0,
    completed: readBoolean(value, 'completed') ?? false,
  };
  const artist = readString(value, 'artist', PLAYER_STATE_LIMITS.shortText);
  if (artist) {
    entry.artist = artist;
  }
  const positionSeconds = readNonNegativeInt(value, 'positionSeconds');
  if (positionSeconds !== undefined) {
    entry.positionSeconds = positionSeconds;
  }
  const bvid = readString(value, 'bvid', 32);
  if (bvid) {
    entry.bvid = bvid;
  }
  const aid = readNonNegativeInt(value, 'aid');
  if (aid !== undefined) {
    entry.aid = aid;
  }
  const page = readPositiveInt(value, 'page');
  if (page !== undefined) {
    entry.page = page;
  }
  const pageTitle = readString(value, 'pageTitle', PLAYER_STATE_LIMITS.shortText);
  if (pageTitle) {
    entry.pageTitle = pageTitle;
  }
  const coverUrl = readSafeUrl(value, 'coverUrl');
  if (coverUrl) {
    entry.coverUrl = coverUrl;
  }
  return entry;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function parsePersistedPlayerState(value: unknown): PersistedPlayerState | null {
  if (!isRecord(value)) {
    return null;
  }
  if (readNumber(value, 'schemaVersion') !== PLAYER_STATE_SCHEMA_VERSION) {
    return null;
  }

  const queue: PlayableItem[] = [];
  const seenQueueIds = new Set<string>();
  for (const rawItem of readArray(value, 'queue')) {
    if (queue.length >= PLAYER_STATE_LIMITS.queueItems) {
      break;
    }
    const item = parsePlayableItem(rawItem);
    if (item && !seenQueueIds.has(item.id)) {
      seenQueueIds.add(item.id);
      queue.push(item);
    }
  }

  const rawCurrentIndex = readNumber(value, 'currentIndex');
  let currentIndex: number | null =
    rawCurrentIndex === undefined ? null : Math.floor(rawCurrentIndex);
  if (currentIndex !== null && (currentIndex < 0 || currentIndex >= queue.length)) {
    currentIndex = queue.length > 0 ? 0 : null;
  }

  const favorites: FavoriteCollection[] = [];
  const seenFavoriteIds = new Set<string>();
  for (const rawCollection of readArray(value, 'favorites')) {
    if (favorites.length >= PLAYER_STATE_LIMITS.favorites) {
      break;
    }
    const collection = parseFavoriteCollection(rawCollection);
    if (collection && !seenFavoriteIds.has(collection.id)) {
      seenFavoriteIds.add(collection.id);
      favorites.push(collection);
    }
  }

  const history: PlayHistoryEntry[] = [];
  for (const rawEntry of readArray(value, 'history')) {
    if (history.length >= PLAYER_STATE_LIMITS.history) {
      break;
    }
    const entry = parseHistoryEntry(rawEntry);
    if (entry) {
      history.push(entry);
    }
  }

  return {
    schemaVersion: PLAYER_STATE_SCHEMA_VERSION,
    queue,
    currentIndex,
    queueMode: readQueueMode(value, 'queueMode') ?? 'sequence',
    volume: clamp(readNumber(value, 'volume') ?? 0.7, 0, 1),
    muted: readBoolean(value, 'muted') ?? false,
    speed: clamp(readNumber(value, 'speed') ?? 1, 0.25, 4),
    favorites,
    history,
  };
}
