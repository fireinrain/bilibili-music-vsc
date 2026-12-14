import type { PlayableItem, VideoMetadata, VideoPage } from '../domain/models';
import type { QueueView } from './queueService';

export interface PartQueue {
  readonly view: QueueView;
  add(item: PlayableItem, position: 'next'): QueueView;
  insert?(index: number, item: PlayableItem): QueueView;
}

export type PartTarget = 'next' | 'previous' | number;

export interface PartSelection {
  index: number;
  page: VideoPage;
}

export interface PartNavigatorOptions {
  resolveVideo(item: PlayableItem): Promise<VideoMetadata>;
  queue: PartQueue;
  now?: () => number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
}

interface CacheEntry {
  video: VideoMetadata;
  storedAt: number;
}

export function toQueueItem(
  video: VideoMetadata,
  page: VideoPage,
  addedAt: number,
): PlayableItem {
  const item: PlayableItem = {
    id: `bvid:${video.bvid}:cid:${page.cid}`,
    aid: video.aid,
    bvid: video.bvid,
    cid: page.cid,
    page: page.pageNumber,
    pageTitle: page.title,
    title: video.title,
    author: video.uploaderName,
    kind: 'music',
    canonicalUrl: video.canonicalUrl,
    addedAt,
  };
  if (video.coverUrl) {
    item.coverUrl = video.coverUrl;
  }
  if (page.durationSeconds !== undefined) {
    item.durationSeconds = page.durationSeconds;
  }
  return item;
}

/**
 * Resolves the next part of the current video and inserts it right after the
 * current queue item. Returns the index to play, or null when there is no next
 * part. Video metadata is cached briefly to avoid one API call per part.
 */
export class PartNavigator {
  private readonly resolveVideo: (item: PlayableItem) => Promise<VideoMetadata>;
  private readonly queue: PartQueue;
  private readonly now: () => number;
  private readonly cacheTtlMs: number;
  private readonly maxCacheEntries: number;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(options: PartNavigatorOptions) {
    this.resolveVideo = (item) => options.resolveVideo(item);
    this.queue = options.queue;
    this.now = options.now ?? (() => Date.now());
    this.cacheTtlMs = Math.max(0, options.cacheTtlMs ?? 5 * 60_000);
    this.maxCacheEntries = Math.max(1, options.maxCacheEntries ?? 50);
  }

  async listParts(current: PlayableItem): Promise<VideoPage[]> {
    if (!current.bvid && current.aid <= 0) {
      return [];
    }
    return (await this.loadVideo(current)).pages;
  }

  /**
   * Selects the next, previous or a specific part. Reuses an existing queue
   * item when possible; otherwise inserts it after (or before) the current one.
   */
  async select(current: PlayableItem, target: PartTarget): Promise<PartSelection | null> {
    if (current.page === undefined && current.cid === undefined) {
      return null;
    }
    if (!current.bvid && current.aid <= 0) {
      return null;
    }

    const video = await this.loadVideo(current);
    const currentIndex = video.pages.findIndex(
      (page) =>
        (current.cid !== undefined && page.cid === current.cid) ||
        (current.page !== undefined && page.pageNumber === current.page),
    );
    const targetIndex =
      typeof target === 'number'
        ? video.pages.findIndex((page) => page.pageNumber === target)
        : target === 'next'
          ? currentIndex + 1
          : currentIndex - 1;
    const page = targetIndex >= 0 ? video.pages[targetIndex] : undefined;
    if (!page) {
      return null;
    }

    const nextItem = toQueueItem(video, page, this.now());
    const existing = this.queue.view.items.findIndex((item) => item.id === nextItem.id);
    if (existing >= 0) {
      return { index: existing, page };
    }

    if (target === 'previous' && this.queue.insert) {
      const at = this.queue.view.currentIndex ?? 0;
      this.queue.insert(at, nextItem);
      return { index: at, page };
    }

    this.queue.add(nextItem, 'next');
    const added = this.queue.view.items.findIndex((item) => item.id === nextItem.id);
    return added >= 0 ? { index: added, page } : null;
  }

  async advance(current: PlayableItem): Promise<number | null> {
    return (await this.select(current, 'next'))?.index ?? null;
  }

  private async loadVideo(item: PlayableItem): Promise<VideoMetadata> {
    const key = item.bvid || `av${item.aid}`;
    const cached = this.cache.get(key);
    const now = this.now();
    if (cached && now - cached.storedAt < this.cacheTtlMs) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached.video;
    }

    const video = await this.resolveVideo(item);
    this.cache.delete(key);
    this.cache.set(key, { video, storedAt: now });
    while (this.cache.size > this.maxCacheEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.cache.delete(oldest);
    }
    return video;
  }
}
