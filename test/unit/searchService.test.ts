import { describe, expect, it } from 'vitest';
import { SearchService, type SearchHistoryStore, type SearchProvider } from '../../src/application/searchService';
import type { DebouncerScheduler } from '../../src/application/debouncer';
import type { SearchPage } from '../../src/providers/mediaProvider';
import type { SearchResultItem, SearchUserItem } from '../../src/domain/models';

function video(id: string): SearchResultItem {
  return {
    aid: Number(id),
    bvid: `BV${id}`,
    typeId: 193,
    title: `video ${id}`,
    author: 'UP',
    durationText: '01:00',
    playCountText: '1',
    publishTimeText: '0',
    tagText: 'MV',
  };
}

class FakeHistory implements SearchHistoryStore {
  saved: string[][] = [];
  constructor(private items: string[] = []) {}
  load(): string[] {
    return [...this.items];
  }
  save(items: readonly string[]): Promise<void> {
    this.items = [...items];
    this.saved.push([...items]);
    return Promise.resolve();
  }
}

function fakeProvider(options: { users?: boolean } = {}): {
  provider: SearchProvider;
  calls: string[];
} {
  const calls: string[] = [];
  const provider: SearchProvider = {
    searchVideos(query, page): Promise<SearchPage<SearchResultItem>> {
      calls.push(`video:${query}:${page}`);
      return Promise.resolve({ items: [video(String(page))], page, hasMore: false });
    },
    suggest(term): Promise<string[]> {
      calls.push(`suggest:${term}`);
      return Promise.resolve([`${term} 1`, `${term} 2`]);
    },
  };
  if (options.users) {
    provider.searchUsers = (query, page): Promise<SearchPage<SearchUserItem>> => {
      calls.push(`user:${query}:${page}`);
      return Promise.resolve({
        items: [{ mid: 1, name: query, fansText: '0', videosText: '0', sign: '' }],
        page,
        hasMore: false,
      });
    };
  }
  return { provider, calls };
}

function invoke(callback: (() => void) | null): void {
  callback?.();
}

describe('SearchService', () => {
  it('caches results until the TTL expires', async () => {
    let now = 0;
    const { provider, calls } = fakeProvider();
    const service = new SearchService({ provider, now: () => now, cacheTtlMs: 1000 });

    await service.searchVideos('周杰伦');
    await service.searchVideos('周杰伦');
    expect(calls).toEqual(['video:周杰伦:1']);

    now = 1001;
    await service.searchVideos('周杰伦');
    expect(calls).toHaveLength(2);
  });

  it('keys the cache by page and query', async () => {
    const { provider, calls } = fakeProvider();
    const service = new SearchService({ provider });
    await service.searchVideos('a', 1);
    await service.searchVideos('a', 2);
    await service.searchVideos('b', 1);
    expect(calls).toHaveLength(3);
  });

  it('skips empty queries', async () => {
    const { provider, calls } = fakeProvider();
    const service = new SearchService({ provider });
    await expect(service.searchVideos('  ')).resolves.toEqual({ items: [], page: 1, hasMore: false });
    expect(calls).toEqual([]);
  });

  it('evicts the least recently used cache entry', async () => {
    const { provider, calls } = fakeProvider();
    const service = new SearchService({ provider, maxCacheEntries: 1 });
    await service.searchVideos('a');
    await service.searchVideos('b');
    await service.searchVideos('a');
    expect(calls).toHaveLength(3);
  });

  it('does not cache failures', async () => {
    let attempts = 0;
    const service = new SearchService({
      provider: {
        searchVideos: () => {
          attempts += 1;
          return attempts === 1 ? Promise.reject(new Error('boom')) : Promise.resolve({ items: [], page: 1, hasMore: false });
        },
      },
    });
    await expect(service.searchVideos('a')).rejects.toThrow('boom');
    await service.searchVideos('a');
    expect(attempts).toBe(2);
  });

  it('returns empty user results when the provider lacks user search', async () => {
    const { provider } = fakeProvider();
    const service = new SearchService({ provider });
    await expect(service.searchUsers('a')).resolves.toEqual({ items: [], page: 1, hasMore: false });
  });

  it('records deduplicated, capped history', async () => {
    const store = new FakeHistory(['old']);
    const { provider } = fakeProvider();
    const service = new SearchService({ provider, historyStore: store, maxHistory: 2 });
    await service.recordHistory('a');
    await service.recordHistory('b');
    await service.recordHistory('a');
    expect(service.history).toEqual(['a', 'b']);
    expect(store.saved.at(-1)).toEqual(['a', 'b']);

    await service.clearHistory();
    expect(service.history).toEqual([]);
  });

  it('removes a single history entry', async () => {
    const store = new FakeHistory();
    const { provider } = fakeProvider();
    const service = new SearchService({ provider, historyStore: store });
    await service.recordHistory('a');
    await service.recordHistory('b');

    await service.removeHistory('a');
    expect(service.history).toEqual(['b']);
    expect(store.saved.at(-1)).toEqual(['b']);

    await service.removeHistory('missing');
    expect(store.saved.at(-1)).toEqual(['b']);
  });

  it('debounces suggestion requests', async () => {
    let pending: (() => void) | null = null;
    const scheduler: DebouncerScheduler = {
      schedule(callback) {
        pending = callback;
        return 1;
      },
      cancel() {
        pending = null;
      },
    };
    const { provider, calls } = fakeProvider();
    const service = new SearchService({ provider, scheduler, suggestDebounceMs: 300 });
    const results: string[][] = [];

    service.scheduleSuggest('a', (items) => results.push(items));
    service.scheduleSuggest('ab', (items) => results.push(items));
    expect(pending).not.toBeNull();
    invoke(pending);
    await new Promise((resolve) => setImmediate(resolve));

    expect(calls).toEqual(['suggest:ab']);
    expect(results).toEqual([['ab 1', 'ab 2']]);
  });
});
