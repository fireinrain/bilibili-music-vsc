import { migratePersistedState } from './migrations';
import {
  PLAYER_STATE_STORAGE_KEY,
  type PersistedPlayerState,
} from './schema';

export interface KeyValueStore {
  get<T>(key: string, defaultValue: T): T;
  update(key: string, value: unknown): PromiseLike<void>;
}

export interface PlayerStateRepositoryOptions {
  key?: string;
  debounceMs?: number;
  onError?: (error: unknown) => void;
}

export class PlayerStateRepository {
  private state: PersistedPlayerState;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly store: KeyValueStore;
  private readonly key: string;
  private readonly debounceMs: number;
  private readonly onError: ((error: unknown) => void) | undefined;

  constructor(store: KeyValueStore, options: PlayerStateRepositoryOptions = {}) {
    this.store = store;
    this.key = options.key ?? PLAYER_STATE_STORAGE_KEY;
    this.debounceMs = Math.max(0, options.debounceMs ?? 500);
    this.onError = options.onError;
    this.state = migratePersistedState(store.get<unknown>(this.key, undefined)).state;
  }

  get snapshot(): PersistedPlayerState {
    return this.state;
  }

  update(mutator: (current: PersistedPlayerState) => PersistedPlayerState): PersistedPlayerState {
    this.state = mutator(this.state);
    this.scheduleSave();
    return this.state;
  }

  async flush(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.store.update(this.key, this.state);
  }

  async dispose(): Promise<void> {
    await this.flush();
  }

  private scheduleSave(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush().catch((error: unknown) => {
        this.onError?.(error);
      });
    }, this.debounceMs);
    this.timer.unref?.();
  }
}
