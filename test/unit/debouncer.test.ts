import { describe, expect, it } from 'vitest';
import { Debouncer, type DebouncerScheduler } from '../../src/application/debouncer';

function manualScheduler(): {
  scheduler: DebouncerScheduler;
  flush(): void;
  pendingCount(): number;
} {
  let nextId = 1;
  const timers = new Map<number, { callback: () => void; delayMs: number }>();
  return {
    scheduler: {
      schedule(callback, delayMs) {
        const id = nextId;
        nextId += 1;
        timers.set(id, { callback, delayMs });
        return id;
      },
      cancel(handle) {
        timers.delete(handle as number);
      },
    },
    flush() {
      const entries = [...timers.entries()];
      timers.clear();
      for (const [, timer] of entries) {
        timer.callback();
      }
    },
    pendingCount() {
      return timers.size;
    },
  };
}

describe('Debouncer', () => {
  it('runs only the last callback in a burst', () => {
    const clock = manualScheduler();
    const debouncer = new Debouncer(300, clock.scheduler);
    const calls: string[] = [];

    debouncer.run(() => calls.push('first'));
    debouncer.run(() => calls.push('second'));
    expect(clock.pendingCount()).toBe(1);
    expect(debouncer.pending).toBe(true);

    clock.flush();
    expect(calls).toEqual(['second']);
    expect(debouncer.pending).toBe(false);
  });

  it('cancels a pending callback', () => {
    const clock = manualScheduler();
    const debouncer = new Debouncer(100, clock.scheduler);
    const calls: string[] = [];
    debouncer.run(() => calls.push('x'));
    debouncer.cancel();
    clock.flush();
    expect(calls).toEqual([]);
    expect(debouncer.pending).toBe(false);
  });
});
