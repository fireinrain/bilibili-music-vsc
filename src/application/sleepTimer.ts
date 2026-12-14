export type SleepTimerAction = 'pause' | 'stop';

export interface SleepTimerScheduler {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  now(): number;
}

const defaultScheduler: SleepTimerScheduler = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
  now: () => Date.now(),
};

/** Fires once after a delay; the extension host owns the resulting playback command. */
export class SleepTimer {
  private readonly onFire: (action: SleepTimerAction) => void;
  private readonly scheduler: SleepTimerScheduler;
  private handle: unknown = null;
  private deadline = 0;
  private action: SleepTimerAction | null = null;

  constructor(onFire: (action: SleepTimerAction) => void, scheduler: SleepTimerScheduler = defaultScheduler) {
    this.onFire = onFire;
    this.scheduler = scheduler;
  }

  get active(): boolean {
    return this.handle !== null;
  }

  get currentAction(): SleepTimerAction | null {
    return this.action;
  }

  start(minutes: number, action: SleepTimerAction = 'pause'): void {
    this.cancel();
    const ms = Math.max(1, Math.round(minutes * 60_000));
    this.deadline = this.scheduler.now() + ms;
    this.action = action;
    this.handle = this.scheduler.setTimeout(() => {
      this.handle = null;
      this.deadline = 0;
      const pending = this.action;
      this.action = null;
      if (pending) {
        this.onFire(pending);
      }
    }, ms);
  }

  cancel(): void {
    if (this.handle !== null) {
      this.scheduler.clearTimeout(this.handle);
      this.handle = null;
    }
    this.deadline = 0;
    this.action = null;
  }

  remainingMs(): number {
    if (this.handle === null) {
      return 0;
    }
    return Math.max(0, this.deadline - this.scheduler.now());
  }
}
