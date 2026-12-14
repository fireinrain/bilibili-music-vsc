export interface SuggestTimer {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const defaultTimer: SuggestTimer = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export interface SuggestSchedulerOptions {
  request: (term: string, signal: AbortSignal) => Promise<string[]>;
  onResult: (term: string, suggestions: string[]) => void;
  onError?: (error: unknown) => void;
  delayMs?: number;
  timer?: SuggestTimer;
}

/**
 * Debounces suggestion requests and aborts the previous in-flight request so
 * a slow response for an older term can never overwrite newer suggestions.
 */
export class SuggestScheduler {
  private readonly request: (term: string, signal: AbortSignal) => Promise<string[]>;
  private readonly onResult: (term: string, suggestions: string[]) => void;
  private readonly onError: ((error: unknown) => void) | undefined;
  private readonly delayMs: number;
  private readonly timer: SuggestTimer;

  private handle: unknown = null;
  private controller: AbortController | null = null;

  constructor(options: SuggestSchedulerOptions) {
    this.request = options.request;
    this.onResult = options.onResult;
    this.onError = options.onError;
    this.delayMs = Math.max(0, options.delayMs ?? 300);
    this.timer = options.timer ?? defaultTimer;
  }

  schedule(term: string): void {
    this.cancel();
    const trimmed = term.trim();
    if (!trimmed) {
      this.onResult('', []);
      return;
    }
    this.handle = this.timer.setTimeout(() => {
      this.handle = null;
      void this.run(trimmed);
    }, this.delayMs);
  }

  cancel(): void {
    if (this.handle !== null) {
      this.timer.clearTimeout(this.handle);
      this.handle = null;
    }
    this.controller?.abort();
    this.controller = null;
  }

  private async run(term: string): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    try {
      const suggestions = await this.request(term, controller.signal);
      if (!controller.signal.aborted) {
        this.onResult(term, suggestions);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        this.onError?.(error);
      }
    } finally {
      if (this.controller === controller) {
        this.controller = null;
      }
    }
  }
}
