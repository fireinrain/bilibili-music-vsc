import { describe, expect, it } from 'vitest';
import {
  SleepTimer,
  type SleepTimerAction,
  type SleepTimerScheduler,
} from '../../src/application/sleepTimer';

function manualScheduler(): {
  scheduler: SleepTimerScheduler;
  advance(ms: number): void;
} {
  let now = 1_000;
  let nextId = 1;
  const timers = new Map<number, { at: number; callback: () => void }>();
  return {
    scheduler: {
      setTimeout(callback, ms) {
        const id = nextId;
        nextId += 1;
        timers.set(id, { at: now + ms, callback });
        return id;
      },
      clearTimeout(handle) {
        timers.delete(handle as number);
      },
      now() {
        return now;
      },
    },
    advance: (ms: number) => {
      now += ms;
      for (const [id, timer] of [...timers]) {
        if (timer.at <= now) {
          timers.delete(id);
          timer.callback();
        }
      }
    },
  };
}

describe('SleepTimer', () => {
  it('fires the requested action after the delay', () => {
    const fired: SleepTimerAction[] = [];
    const clock = manualScheduler();
    const timer = new SleepTimer((action) => fired.push(action), clock.scheduler);

    timer.start(1, 'pause');
    expect(timer.active).toBe(true);
    expect(timer.remainingMs()).toBe(60_000);

    clock.advance(59_999);
    expect(fired).toEqual([]);
    clock.advance(1);
    expect(fired).toEqual(['pause']);
    expect(timer.active).toBe(false);
  });

  it('cancels a pending timer', () => {
    const fired: SleepTimerAction[] = [];
    const clock = manualScheduler();
    const timer = new SleepTimer((action) => fired.push(action), clock.scheduler);

    timer.start(1, 'stop');
    timer.cancel();
    clock.advance(120_000);
    expect(fired).toEqual([]);
    expect(timer.active).toBe(false);
  });

  it('restarts from the new delay', () => {
    const fired: SleepTimerAction[] = [];
    const clock = manualScheduler();
    const timer = new SleepTimer((action) => fired.push(action), clock.scheduler);

    timer.start(1, 'pause');
    clock.advance(30_000);
    timer.start(1, 'stop');
    clock.advance(30_000);
    expect(fired).toEqual([]);
    clock.advance(30_000);
    expect(fired).toEqual(['stop']);
  });
});
