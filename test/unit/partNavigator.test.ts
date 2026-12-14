import { describe, expect, it } from 'vitest';
import {
  PartNavigator,
  toQueueItem,
  type PartQueue,
} from '../../src/application/partNavigator';
import type { PlayableItem, VideoMetadata, VideoPage } from '../../src/domain/models';
import type { QueueView } from '../../src/application/queueService';
import { makeItem } from '../fixtures/factories';

function page(pageNumber: number): VideoPage {
  return { pageNumber, cid: pageNumber * 10, title: `P${pageNumber}`, durationSeconds: 60 };
}

function video(pages: VideoPage[] = [page(1), page(2), page(3)]): VideoMetadata {
  return {
    providerId: 'bilibili',
    aid: 1,
    bvid: 'BV1',
    title: 'Video',
    uploaderName: 'UP',
    coverUrl: 'https://i0.hdslb.com/cover.jpg',
    pages,
    canonicalUrl: 'https://www.bilibili.com/video/BV1',
  };
}

class FakeQueue implements PartQueue {
  items: PlayableItem[];
  currentIndex: number | null;

  constructor(items: PlayableItem[], currentIndex: number | null) {
    this.items = items;
    this.currentIndex = currentIndex;
  }

  get view(): QueueView {
    return {
      items: this.items,
      currentIndex: this.currentIndex,
      currentItem: this.currentIndex === null ? null : (this.items[this.currentIndex] ?? null),
      mode: 'sequence',
    };
  }

  add(item: PlayableItem, position: 'next'): QueueView {
    if (position === 'next' && this.currentIndex !== null) {
      this.items.splice(this.currentIndex + 1, 0, item);
    } else {
      this.items.push(item);
    }
    return this.view;
  }

  insert(index: number, item: PlayableItem): QueueView {
    this.items.splice(index, 0, item);
    if (this.currentIndex !== null && this.currentIndex >= index) {
      this.currentIndex += 1;
    }
    return this.view;
  }
}

const currentPart = makeItem({ id: 'part-1', bvid: 'BV1', cid: 10, page: 1 });

describe('PartNavigator', () => {
  it('inserts and returns the next part', async () => {
    const queue = new FakeQueue([currentPart], 0);
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.resolve(video()),
      queue,
      now: () => 1000,
    });

    await expect(navigator.advance(currentPart)).resolves.toBe(1);
    expect(queue.items[1]).toMatchObject({ id: 'bvid:BV1:cid:20', page: 2, cid: 20 });
    expect(queue.items[1]?.addedAt).toBe(1000);
  });

  it('returns null at the last part', async () => {
    const lastPart = makeItem({ id: 'part-3', bvid: 'BV1', cid: 30, page: 3 });
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.resolve(video()),
      queue: new FakeQueue([lastPart], 0),
    });
    await expect(navigator.advance(lastPart)).resolves.toBeNull();
  });

  it('returns an existing index instead of duplicating', async () => {
    const existing = makeItem({ id: 'bvid:BV1:cid:20', bvid: 'BV1', cid: 20, page: 2 });
    const queue = new FakeQueue([currentPart, existing], 0);
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.resolve(video()),
      queue,
    });
    await expect(navigator.advance(currentPart)).resolves.toBe(1);
    expect(queue.items).toHaveLength(2);
  });

  it('caches video metadata', async () => {
    let calls = 0;
    const queue = new FakeQueue([currentPart], 0);
    const navigator = new PartNavigator({
      resolveVideo: () => {
        calls += 1;
        return Promise.resolve(video());
      },
      queue,
      now: () => 1000,
    });

    await navigator.advance(currentPart);
    const second = queue.items[1];
    if (!second) {
      throw new Error('missing second part');
    }
    queue.currentIndex = 1;
    await navigator.advance(second);
    expect(calls).toBe(1);
  });

  it('refreshes the cache after the TTL', async () => {
    let calls = 0;
    let now = 0;
    const queue = new FakeQueue([currentPart], 0);
    const navigator = new PartNavigator({
      resolveVideo: () => {
        calls += 1;
        return Promise.resolve(video());
      },
      queue,
      now: () => now,
      cacheTtlMs: 100,
    });

    await navigator.advance(currentPart);
    now = 101;
    queue.currentIndex = 0;
    await navigator.advance(currentPart);
    expect(calls).toBe(2);
  });

  it('returns null without a page or cid', async () => {
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.reject(new Error('must not resolve')),
      queue: new FakeQueue([], null),
    });
    await expect(navigator.advance(makeItem({ page: undefined, cid: undefined }))).resolves.toBeNull();
  });

  it('selects the previous part by inserting before the current item', async () => {
    const current = makeItem({ id: 'part-2', bvid: 'BV1', cid: 20, page: 2 });
    const queue = new FakeQueue([current], 0);
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.resolve(video()),
      queue,
      now: () => 1,
    });

    const result = await navigator.select(current, 'previous');
    expect(result?.index).toBe(0);
    expect(result?.page.pageNumber).toBe(1);
    expect(queue.items.map((item) => item.id)).toEqual(['bvid:BV1:cid:10', 'part-2']);
    expect(queue.currentIndex).toBe(1);
  });

  it('selects a specific part by page number', async () => {
    const queue = new FakeQueue([currentPart], 0);
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.resolve(video()),
      queue,
    });
    const result = await navigator.select(currentPart, 3);
    expect(result?.index).toBe(1);
    expect(queue.items[1]?.page).toBe(3);
  });

  it('lists parts', async () => {
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.resolve(video()),
      queue: new FakeQueue([], null),
    });
    await expect(navigator.listParts(currentPart)).resolves.toHaveLength(3);
  });

  it('returns null for missing parts', async () => {
    const navigator = new PartNavigator({
      resolveVideo: () => Promise.resolve(video()),
      queue: new FakeQueue([currentPart], 0),
    });
    await expect(navigator.select(currentPart, 99)).resolves.toBeNull();

    const last = makeItem({ id: 'last', bvid: 'BV1', cid: 30, page: 3 });
    await expect(navigator.select(last, 'next')).resolves.toBeNull();
  });

  it('maps a part into a queue item', () => {
    const item = toQueueItem(video(), page(2), 42);
    expect(item).toMatchObject({
      id: 'bvid:BV1:cid:20',
      aid: 1,
      bvid: 'BV1',
      cid: 20,
      page: 2,
      pageTitle: 'P2',
      title: 'Video',
      author: 'UP',
      addedAt: 42,
      durationSeconds: 60,
      coverUrl: 'https://i0.hdslb.com/cover.jpg',
    });
  });
});
