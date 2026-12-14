import { describe, expect, it } from 'vitest';
import { QueueService, type QueueStateSource } from '../../src/application/queueService';
import { QueueNavigator } from '../../src/domain/queue';
import { defaultPlayerState, type PersistedPlayerState } from '../../src/storage/schema';
import { makeItem, seededRandom } from '../fixtures/factories';

class FakeSource implements QueueStateSource {
  snapshot: PersistedPlayerState = defaultPlayerState();
  updates = 0;

  update(mutator: (current: PersistedPlayerState) => PersistedPlayerState): PersistedPlayerState {
    this.snapshot = mutator(this.snapshot);
    this.updates += 1;
    return this.snapshot;
  }
}

describe('QueueService', () => {
  it('adds items and persists the result', () => {
    const source = new FakeSource();
    const views: number[] = [];
    const service = new QueueService(source, (view) => views.push(view.items.length));
    const item = makeItem();

    service.add(item);
    expect(source.snapshot.queue.map((entry) => entry.id)).toEqual([item.id]);
    expect(source.updates).toBe(1);
    expect(views).toEqual([1]);
  });

  it('inserts next to the current item', () => {
    const source = new FakeSource();
    const service = new QueueService(source);
    const [a, b, c] = [makeItem(), makeItem(), makeItem()];
    service.add(a);
    service.add(b);
    service.play(0);
    service.add(c, 'next');
    expect(source.snapshot.queue.map((entry) => entry.id)).toEqual([a.id, c.id, b.id]);
    expect(source.snapshot.currentIndex).toBe(0);
  });

  it('removes the current item and selects the next one', () => {
    const source = new FakeSource();
    const service = new QueueService(source);
    const [a, b, c] = [makeItem(), makeItem(), makeItem()];
    for (const item of [a, b, c]) {
      service.add(item);
    }
    service.play(1);
    service.remove(1);
    expect(source.snapshot.queue.map((entry) => entry.id)).toEqual([a.id, c.id]);
    expect(source.snapshot.currentIndex).toBe(1);
  });

  it('keeps the current item after a reorder', () => {
    const source = new FakeSource();
    const service = new QueueService(source);
    const [a, b, c] = [makeItem(), makeItem(), makeItem()];
    for (const item of [a, b, c]) {
      service.add(item);
    }
    service.play(1);
    service.move(1, 2);
    expect(source.snapshot.queue.map((entry) => entry.id)).toEqual([a.id, c.id, b.id]);
    expect(source.snapshot.currentIndex).toBe(2);
  });

  it('clamps play index and clears the queue', () => {
    const source = new FakeSource();
    const service = new QueueService(source);
    service.add(makeItem());
    service.play(99);
    expect(source.snapshot.currentIndex).toBe(0);
    service.clear();
    expect(source.snapshot.queue).toEqual([]);
    expect(source.snapshot.currentIndex).toBeNull();
  });

  it('navigates sequence and single-repeat modes', () => {
    const source = new FakeSource();
    const service = new QueueService(source);
    for (const item of [makeItem(), makeItem(), makeItem()]) {
      service.add(item);
    }
    service.play(2);
    expect(service.next()).toBe(0);
    expect(service.previous()).toBe(2);

    service.setMode('singleRepeat');
    expect(service.autoNext()).toBe(2);
    expect(service.next()).toBe(0);
  });

  it('does not repeat immediately in shuffle mode', () => {
    const source = new FakeSource();
    const service = new QueueService(
      source,
      undefined,
      new QueueNavigator(seededRandom(5)),
    );
    for (const item of [makeItem(), makeItem(), makeItem(), makeItem()]) {
      service.add(item);
    }
    service.setMode('shuffle');
    const first = service.next();
    const second = service.next();
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
  });

  it('restores a queue', () => {
    const source = new FakeSource();
    const service = new QueueService(source);
    const [a, b] = [makeItem(), makeItem()];
    service.restore([a, b], 1);
    expect(source.snapshot.queue).toHaveLength(2);
    expect(source.snapshot.currentIndex).toBe(1);
  });

  it('inserts an item at an arbitrary index', () => {
    const source = new FakeSource();
    const service = new QueueService(source);
    const [a, b] = [makeItem(), makeItem()];
    service.add(a);
    service.play(0);
    service.insert(0, b);
    expect(source.snapshot.queue.map((item) => item.id)).toEqual([b.id, a.id]);
    expect(source.snapshot.currentIndex).toBe(1);
  });
});
