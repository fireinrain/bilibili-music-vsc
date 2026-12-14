import { describe, expect, it } from 'vitest';
import type * as vscode from 'vscode';
import {
  RESUME_POSITIONS_KEY,
  ResumePositionStore,
} from '../../src/storage/resumePositionStore';

class FakeMemento {
  values = new Map<string, unknown>();
  updates = 0;

  get<T>(key: string, defaultValue: T): T {
    return (this.values.get(key) as T | undefined) ?? defaultValue;
  }

  update(key: string, value: unknown): Promise<void> {
    this.values.set(key, value);
    this.updates += 1;
    return Promise.resolve();
  }
}

function asMemento(memento: FakeMemento): vscode.Memento {
  return memento as unknown as vscode.Memento;
}

describe('ResumePositionStore', () => {
  it('stores and reads rounded positions', () => {
    const memento = new FakeMemento();
    const store = new ResumePositionStore(asMemento(memento));
    store.set('track:1', 42.4);
    expect(store.get('track:1')).toBe(42);
    expect(memento.values.get(RESUME_POSITIONS_KEY)).toEqual({ 'track:1': 42 });
  });

  it('ignores invalid positions', () => {
    const store = new ResumePositionStore(asMemento(new FakeMemento()));
    store.set('a', 0);
    store.set('b', -1);
    store.set('c', Number.NaN);
    store.set('', 10);
    expect(store.get('a')).toBeUndefined();
    expect(store.get('b')).toBeUndefined();
    expect(store.get('c')).toBeUndefined();
  });

  it('clears a position', () => {
    const memento = new FakeMemento();
    const store = new ResumePositionStore(asMemento(memento));
    store.set('a', 10);
    store.clear('a');
    expect(store.get('a')).toBeUndefined();
    expect(memento.values.get(RESUME_POSITIONS_KEY)).toEqual({});
  });

  it('caps the number of remembered tracks', () => {
    const memento = new FakeMemento();
    const store = new ResumePositionStore(asMemento(memento), 2);
    store.set('a', 10);
    store.set('b', 20);
    store.set('c', 30);
    expect(store.get('a')).toBeUndefined();
    expect(store.get('b')).toBe(20);
    expect(store.get('c')).toBe(30);
  });

  it('sanitizes persisted data', () => {
    const memento = new FakeMemento();
    memento.values.set(RESUME_POSITIONS_KEY, {
      good: 12,
      zero: 0,
      text: 'x',
      huge: 999999,
    });
    const store = new ResumePositionStore(asMemento(memento));
    expect(store.get('good')).toBe(12);
    expect(store.get('zero')).toBeUndefined();
    expect(store.get('text')).toBeUndefined();
    expect(store.get('huge')).toBeUndefined();
  });
});
