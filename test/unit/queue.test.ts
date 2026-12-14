import { describe, expect, it } from 'vitest';
import {
  EMPTY_QUEUE,
  QueueNavigator,
  addToQueue,
  clearQueue,
  currentItem,
  insertAt,
  move,
  playAt,
  removeAt,
  replaceQueue,
} from '../../src/domain/queue';
import { makeItem, seededRandom } from '../fixtures/factories';

describe('queue mutations', () => {
  it('appends without changing the current index', () => {
    const a = makeItem();
    const b = makeItem();
    const queue = { items: [a], currentIndex: 0 };
    const next = addToQueue(queue, b);
    expect(next.items.map((item) => item.id)).toEqual([a.id, b.id]);
    expect(next.currentIndex).toBe(0);
  });

  it('inserts next to the current item', () => {
    const a = makeItem();
    const b = makeItem();
    const c = makeItem();
    const queue = { items: [a, b], currentIndex: 0 };
    const next = addToQueue(queue, c, 'next');
    expect(next.items.map((item) => item.id)).toEqual([a.id, c.id, b.id]);
    expect(next.currentIndex).toBe(0);
  });

  it('prepends and shifts the current index', () => {
    const a = makeItem();
    const b = makeItem();
    const queue = { items: [a], currentIndex: 0 };
    const next = addToQueue(queue, b, 'start');
    expect(next.items.map((item) => item.id)).toEqual([b.id, a.id]);
    expect(next.currentIndex).toBe(1);
  });

  it('keeps a null current index when adding to an empty queue', () => {
    const next = addToQueue(EMPTY_QUEUE, makeItem());
    expect(next.currentIndex).toBeNull();
  });

  it('removes an item before the current one and shifts the index', () => {
    const items = [makeItem(), makeItem(), makeItem()];
    const next = removeAt({ items, currentIndex: 2 }, 0);
    expect(next.items).toHaveLength(2);
    expect(next.currentIndex).toBe(1);
  });

  it('selects the next item when the current one is removed', () => {
    const items = [makeItem(), makeItem(), makeItem()];
    const next = removeAt({ items, currentIndex: 1 }, 1);
    expect(next.currentIndex).toBe(1);
    expect(next.items[1]?.id).toBe(items[2]?.id);
  });

  it('clamps to the last item when removing the tail', () => {
    const items = [makeItem(), makeItem()];
    const next = removeAt({ items, currentIndex: 1 }, 1);
    expect(next.currentIndex).toBe(0);
  });

  it('returns an empty queue when the last item is removed', () => {
    const next = removeAt({ items: [makeItem()], currentIndex: 0 }, 0);
    expect(next).toEqual(EMPTY_QUEUE);
  });

  it('ignores out-of-range removals', () => {
    const queue = { items: [makeItem()], currentIndex: 0 };
    expect(removeAt(queue, 3)).toBe(queue);
  });

  it('keeps the current item selected after a reorder', () => {
    const [a, b, c] = [makeItem(), makeItem(), makeItem()];
    const next = move({ items: [a, b, c], currentIndex: 1 }, 1, 2);
    expect(next.items.map((item) => item.id)).toEqual([a.id, c.id, b.id]);
    expect(next.currentIndex).toBe(2);
  });

  it('inserts at an arbitrary position and keeps the current item', () => {
    const [a, b, c] = [makeItem(), makeItem(), makeItem()];
    const next = insertAt({ items: [a, b], currentIndex: 1 }, 1, c);
    expect(next.items.map((item) => item.id)).toEqual([a.id, c.id, b.id]);
    expect(next.currentIndex).toBe(2);
  });

  it('clamps insertion positions', () => {
    const a = makeItem();
    const b = makeItem();
    expect(insertAt({ items: [a], currentIndex: null }, 99, b).items).toHaveLength(2);
    expect(insertAt({ items: [a], currentIndex: null }, -5, b).items[0]?.id).toBe(b.id);
  });

  it('ignores invalid moves', () => {
    const queue = { items: [makeItem()], currentIndex: 0 };
    expect(move(queue, 0, 0)).toBe(queue);
    expect(move(queue, 0, 5)).toBe(queue);
  });

  it('clamps playAt into range', () => {
    const items = [makeItem(), makeItem(), makeItem()];
    expect(playAt({ items, currentIndex: null }, 99).currentIndex).toBe(2);
    expect(playAt({ items, currentIndex: null }, -1).currentIndex).toBe(0);
  });

  it('replaces the queue and clamps the current index', () => {
    const items = [makeItem(), makeItem()];
    expect(replaceQueue(items, 5).currentIndex).toBe(1);
    expect(replaceQueue([]).currentIndex).toBeNull();
  });

  it('clears the queue', () => {
    expect(clearQueue()).toEqual(EMPTY_QUEUE);
  });

  it('reads the current item', () => {
    const item = makeItem();
    expect(currentItem({ items: [item], currentIndex: 0 })).toBe(item);
    expect(currentItem(EMPTY_QUEUE)).toBeNull();
  });
});

describe('QueueNavigator', () => {
  it('wraps in sequence mode', () => {
    const items = [makeItem(), makeItem(), makeItem()];
    const navigator = new QueueNavigator(seededRandom(1));
    expect(navigator.next(items, 2, 'sequence')).toBe(0);
    expect(navigator.previous(items, 0, 'sequence')).toBe(2);
  });

  it('repeats the current item on auto-next in single-repeat mode', () => {
    const items = [makeItem(), makeItem()];
    const navigator = new QueueNavigator(seededRandom(1));
    expect(navigator.autoNext(items, 0, 'singleRepeat')).toBe(0);
    expect(navigator.next(items, 0, 'singleRepeat')).toBe(1);
  });

  it('visits every item once per shuffle cycle', () => {
    const items = [makeItem(), makeItem(), makeItem(), makeItem()];
    const navigator = new QueueNavigator(seededRandom(7));
    const visited: number[] = [];
    let index: number | null = null;
    for (let i = 0; i < items.length; i += 1) {
      index = navigator.next(items, index, 'shuffle');
      expect(index).not.toBeNull();
      visited.push(index ?? -1);
    }
    expect(new Set(visited).size).toBe(items.length);
  });

  it('does not immediately repeat when a shuffle cycle restarts', () => {
    const items = [makeItem(), makeItem(), makeItem()];
    const navigator = new QueueNavigator(seededRandom(3));
    let index: number | null = null;
    for (let i = 0; i < items.length; i += 1) {
      index = navigator.next(items, index, 'shuffle');
    }
    const last = index;
    const next = navigator.next(items, last, 'shuffle');
    expect(next).not.toBe(last);
  });

  it('walks back through shuffle history', () => {
    const items = [makeItem(), makeItem(), makeItem(), makeItem()];
    const navigator = new QueueNavigator(seededRandom(11));
    const first = navigator.next(items, null, 'shuffle');
    const second = navigator.next(items, first, 'shuffle');
    expect(navigator.previous(items, second, 'shuffle')).toBe(first);
  });
});
