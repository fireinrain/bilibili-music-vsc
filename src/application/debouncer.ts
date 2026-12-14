export interface DebouncerScheduler {
  schedule(callback: () => void, delayMs: number): unknown;
  cancel(handle: unknown): void;
}

const defaultScheduler: DebouncerScheduler = {
  schedule: (callback, delayMs) => setTimeout(callback, delayMs),
  cancel: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

/** Collapses rapid calls into the last one after a quiet period. */
export class Debouncer {
  private handle: unknown = null;
  private readonly delayMs: number;
  private readonly scheduler: DebouncerScheduler;

  constructor(delayMs: number, scheduler: DebouncerScheduler = defaultScheduler) {
    this.delayMs = Math.max(0, delayMs);
    this.scheduler = scheduler;
  }

  get pending(): boolean {
    return this.handle !== null;
  }

  run(callback: () => void): void {
    this.cancel();
    this.handle = this.scheduler.schedule(() => {
      this.handle = null;
      callback();
    }, this.delayMs);
  }

  cancel(): void {
    if (this.handle !== null) {
      this.scheduler.cancel(this.handle);
      this.handle = null;
    }
  }
}
