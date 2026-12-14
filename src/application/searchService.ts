import type { SearchResultItem, SearchUserItem } from '../domain/models';
import { Debouncer } from './debouncer';
import type { SearchPage } from '../providers/mediaProvider';

export interface SearchProvider {
  searchVideos(
    query: string,
    page: number,
    signal?: AbortSignal,
  ): Promise<SearchPage<SearchResultItem>>;
  searchUsers?(
    query: string,
    page: number,
    signal?: AbortSignal,
  ): Promise<SearchPage<SearchUserItem>>;
  suggest?(term: string, signal?: AbortSignal): Promise<string[]>;
}

export interface SearchHistoryStore {
  load(): string[];
  save(items: readonly string[]): Promise<void>;
}

export interface SearchServiceOptions {
  provider: SearchProvider;
  historyStore?: SearchHistoryStore;
  now?: () => number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
  maxHistory?: number;
  suggestDebounceMs?: number;
  scheduler?: ConstructorParameters<typeof Debouncer>[1];
}

interface CacheEntry {
  storedAt: number;
  value: unknown;
}

/** Debounced, cached facade over the Bilibili search provider. */
export class SearchService {
  private readonly provider: SearchProvider;
  private readonly historyStore: SearchHistoryStore | undefined;
  private readonly now: () => number;
  private readonly cacheTtlMs: number;
  private readonly maxCacheEntries: number;
  private readonly maxHistory: number;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly suggestDebouncer: Debouncer;
  private historyItems: string[];

  constructor(options: SearchServiceOptions) {
    this.provider = options.provider;
    this.historyStore = options.historyStore;
    this.now = options.now ?? (() => Date.now());
    this.cacheTtlMs = Math.max(0, options.cacheTtlMs ?? 5 * 60_000);
    this.maxCacheEntries = Math.max(1, options.maxCacheEntries ?? 100);
    this.maxHistory = Math.max(1, options.maxHistory ?? 20);
    this.suggestDebouncer = new Debouncer(
      Math.max(0, options.suggestDebounceMs ?? 300),
      options.scheduler,
    );
    this.historyItems = this.normalizeHistory(this.historyStore?.load() ?? []);
  }

  get history(): readonly string[] {
    return this.historyItems;
  }

  searchVideos(
    query: string,
    page = 1,
    signal?: AbortSignal,
  ): Promise<SearchPage<SearchResultItem>> {
    const trimmed = query.trim();
    if (!trimmed) {
      return Promise.resolve({ items: [], page, hasMore: false });
    }
    return this.cached(`video:${trimmed}:${page}`, () =>
      this.provider.searchVideos(trimmed, page, signal),
    );
  }

  searchUsers(query: string, page = 1, signal?: AbortSignal): Promise<SearchPage<SearchUserItem>> {
    const trimmed = query.trim();
    const provider = this.provider;
    if (!trimmed || !provider.searchUsers) {
      return Promise.resolve({ items: [], page, hasMore: false });
    }
    const searchUsers = provider.searchUsers.bind(provider);
    return this.cached(`user:${trimmed}:${page}`, () => searchUsers(trimmed, page, signal));
  }

  suggest(term: string, signal?: AbortSignal): Promise<string[]> {
    const trimmed = term.trim();
    const provider = this.provider;
    if (!trimmed || !provider.suggest) {
      return Promise.resolve([]);
    }
    const suggest = provider.suggest.bind(provider);
    return suggest(trimmed, signal);
  }

  /** Debounced suggestion request; only the last term in a burst runs. */
  scheduleSuggest(
    term: string,
    onResult: (items: string[]) => void,
    onError?: (error: unknown) => void,
  ): void {
    const trimmed = term.trim();
    if (!trimmed) {
      this.suggestDebouncer.cancel();
      onResult([]);
      return;
    }
    this.suggestDebouncer.run(() => {
      void this.suggest(trimmed).then(onResult, (error: unknown) => {
        onError?.(error);
      });
    });
  }

  async recordHistory(query: string): Promise<void> {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    this.historyItems = this.normalizeHistory([
      trimmed,
      ...this.historyItems.filter((entry) => entry !== trimmed),
    ]);
    await this.historyStore?.save(this.historyItems);
  }

  async clearHistory(): Promise<void> {
    this.historyItems = [];
    await this.historyStore?.save([]);
  }

  async removeHistory(query: string): Promise<void> {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    const next = this.historyItems.filter((entry) => entry !== trimmed);
    if (next.length === this.historyItems.length) {
      return;
    }
    this.historyItems = next;
    await this.historyStore?.save(this.historyItems);
  }

  clearCache(): void {
    this.cache.clear();
  }

  dispose(): void {
    this.suggestDebouncer.cancel();
  }

  private async cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const now = this.now();
    const hit = this.cache.get(key);
    if (hit && now - hit.storedAt < this.cacheTtlMs) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit.value as T;
    }
    if (hit) {
      this.cache.delete(key);
    }
    const value = await load();
    this.cache.set(key, { storedAt: this.now(), value });
    while (this.cache.size > this.maxCacheEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.cache.delete(oldest);
    }
    return value;
  }

  private normalizeHistory(items: readonly string[]): string[] {
    const result: string[] = [];
    for (const item of items) {
      const trimmed = item.trim();
      if (trimmed && !result.includes(trimmed)) {
        result.push(trimmed);
      }
      if (result.length >= this.maxHistory) {
        break;
      }
    }
    return result;
  }
}
