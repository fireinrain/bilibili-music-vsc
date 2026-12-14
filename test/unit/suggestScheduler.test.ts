import { describe, expect, it } from 'vitest';
import {
  SuggestScheduler,
  type SuggestTimer,
} from '../../src/application/suggestScheduler';

function manualTimer(): { timer: SuggestTimer; flush(): void; pending(): number } {
  let nextId = 1;
  const timers = new Map<number, () => void>();
  return {
    timer: {
      setTimeout(callback) {
        const id = nextId;
        nextId += 1;
        timers.set(id, callback);
        return id;
      },
      clearTimeout(handle) {
        timers.delete(handle as number);
      },
    },
    flush() {
      const callbacks = [...timers.values()];
      timers.clear();
      for (const callback of callbacks) {
        callback();
      }
    },
    pending() {
      return timers.size;
    },
  };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('SuggestScheduler', () => {
  it('debounces rapid input', async () => {
    const clock = manualTimer();
    const requests: string[] = [];
    const results: Array<[string, string[]]> = [];
    const scheduler = new SuggestScheduler({
      timer: clock.timer,
      request: (term) => {
        requests.push(term);
        return Promise.resolve([`${term} result`]);
      },
      onResult: (term, items) => results.push([term, items]),
    });

    scheduler.schedule('a');
    scheduler.schedule('ab');
    scheduler.schedule('abc');
    expect(clock.pending()).toBe(1);

    clock.flush();
    await tick();
    expect(requests).toEqual(['abc']);
    expect(results).toEqual([['abc', ['abc result']]]);
  });

  it('aborts the previous request and ignores its late result', async () => {
    const clock = manualTimer();
    const first = deferred<string[]>();
    const signals: AbortSignal[] = [];
    const results: Array<[string, string[]]> = [];
    const scheduler = new SuggestScheduler({
      timer: clock.timer,
      request: (term, signal) => {
        signals.push(signal);
        return term === 'a' ? first.promise : Promise.resolve(['b result']);
      },
      onResult: (term, items) => results.push([term, items]),
    });

    scheduler.schedule('a');
    clock.flush();
    expect(signals[0]?.aborted).toBe(false);

    scheduler.schedule('b');
    expect(signals[0]?.aborted).toBe(true);
    clock.flush();
    await tick();
    expect(results).toEqual([['b', ['b result']]]);

    first.resolve(['a result']);
    await tick();
    expect(results).toEqual([['b', ['b result']]]);
  });

  it('emits an empty result for a blank term and skips the request', () => {
    const clock = manualTimer();
    const results: Array<[string, string[]]> = [];
    const scheduler = new SuggestScheduler({
      timer: clock.timer,
      request: () => Promise.reject(new Error('must not call')),
      onResult: (term, items) => results.push([term, items]),
    });
    scheduler.schedule('   ');
    expect(results).toEqual([['', []]]);
    expect(clock.pending()).toBe(0);
  });

  it('reports errors only for the active request', async () => {
    const clock = manualTimer();
    const errors: unknown[] = [];
    const scheduler = new SuggestScheduler({
      timer: clock.timer,
      request: () => Promise.reject(new Error('boom')),
      onResult: () => undefined,
      onError: (error) => errors.push(error),
    });
    scheduler.schedule('a');
    clock.flush();
    await tick();
    expect(errors).toHaveLength(1);
  });
});
