import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PlayerStateRepository,
  type KeyValueStore,
} from '../../src/storage/playerStateRepository';
import { PLAYER_STATE_STORAGE_KEY } from '../../src/storage/schema';

class FakeStore implements KeyValueStore {
  value: unknown;
  updates: unknown[] = [];

  constructor(initial?: unknown) {
    this.value = initial;
  }

  get<T>(_key: string, defaultValue: T): T {
    return (this.value as T | undefined) ?? defaultValue;
  }

  update(_key: string, value: unknown): Promise<void> {
    this.value = value;
    this.updates.push(value);
    return Promise.resolve();
  }
}

class FailingStore extends FakeStore {
  override update(): Promise<void> {
    return Promise.reject(new Error('disk full'));
  }
}

describe('PlayerStateRepository', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads a migrated snapshot from the store', () => {
    const store = new FakeStore({ schemaVersion: 0, volume: 0.2 });
    const repository = new PlayerStateRepository(store, { debounceMs: 0 });
    expect(repository.snapshot.volume).toBe(0.2);
  });

  it('debounces writes', async () => {
    vi.useFakeTimers();
    const store = new FakeStore();
    const repository = new PlayerStateRepository(store, { debounceMs: 500 });

    repository.update((state) => ({ ...state, volume: 0.3 }));
    expect(store.updates).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(499);
    expect(store.updates).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);
    expect(store.updates).toHaveLength(1);
    expect((store.updates[0] as { volume: number }).volume).toBe(0.3);
  });

  it('coalesces multiple updates into one write', async () => {
    vi.useFakeTimers();
    const store = new FakeStore();
    const repository = new PlayerStateRepository(store, { debounceMs: 100 });
    repository.update((state) => ({ ...state, volume: 0.1 }));
    repository.update((state) => ({ ...state, volume: 0.2 }));
    await vi.advanceTimersByTimeAsync(100);
    expect(store.updates).toHaveLength(1);
  });

  it('flushes immediately', async () => {
    const store = new FakeStore();
    const repository = new PlayerStateRepository(store, { debounceMs: 1000 });
    repository.update((state) => ({ ...state, muted: true }));
    await repository.flush();
    expect(store.updates).toHaveLength(1);
  });

  it('flushes on dispose', async () => {
    const store = new FakeStore();
    const repository = new PlayerStateRepository(store, { debounceMs: 1000 });
    repository.update((state) => ({ ...state, muted: true }));
    await repository.dispose();
    expect(store.updates).toHaveLength(1);
  });

  it('reports write errors instead of throwing', async () => {
    vi.useFakeTimers();
    const errors: unknown[] = [];
    const repository = new PlayerStateRepository(new FailingStore(), {
      debounceMs: 10,
      onError: (error) => errors.push(error),
    });
    repository.update((state) => ({ ...state, volume: 0.4 }));
    await vi.advanceTimersByTimeAsync(10);
    expect(errors).toHaveLength(1);
  });

  it('uses the documented storage key', async () => {
    const keys: string[] = [];
    const store: KeyValueStore = {
      get: <T,>(key: string, defaultValue: T): T => {
        keys.push(key);
        return defaultValue;
      },
      update: (key) => {
        keys.push(key);
        return Promise.resolve();
      },
    };
    const repository = new PlayerStateRepository(store, { debounceMs: 0 });
    await repository.flush();
    expect(keys.every((key) => key === PLAYER_STATE_STORAGE_KEY)).toBe(true);
  });
});
