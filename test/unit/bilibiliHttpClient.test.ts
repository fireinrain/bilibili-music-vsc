import { describe, expect, it } from 'vitest';
import {
  BilibiliHttpClient,
  backoffDelay,
  parseRetryAfter,
  type FetchLike,
} from '../../src/providers/bilibili/bilibiliHttpClient';
import { PlayerError } from '../../src/domain/errors';

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
}

interface Captured {
  url: string;
  init: RequestInit | undefined;
}

function fakeFetch(responses: Array<Response | Error>): { fetchImpl: FetchLike; calls: Captured[] } {
  const calls: Captured[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) {
      return Promise.reject(new Error('no more responses'));
    }
    if (next instanceof Error) {
      return Promise.reject(next);
    }
    return Promise.resolve(next);
  };
  return { fetchImpl, calls };
}

const wbiKeys = { imgKey: '7cd084941338484aae1ad9425b84077c', subKey: '4932caff0ff746eab6f01bf08b70ac45' };

describe('BilibiliHttpClient', () => {
  it('attaches the cookie by default and omits it anonymously', async () => {
    const { fetchImpl, calls } = fakeFetch([
      jsonResponse({ code: 0, data: {} }),
      jsonResponse({ code: 0, data: {} }),
    ]);
    const client = new BilibiliHttpClient({
      fetchImpl,
      cookieProvider: () => 'SESSDATA=abc',
    });

    await client.getJson('/x/test');
    await client.getJson('/x/test', { anonymous: true });

    const firstHeaders = calls[0]?.init?.headers as Record<string, string> | undefined;
    const secondHeaders = calls[1]?.init?.headers as Record<string, string> | undefined;
    expect(firstHeaders?.Cookie).toBe('SESSDATA=abc');
    expect(secondHeaders?.Cookie).toBeUndefined();
  });

  it('signs wbi requests', async () => {
    const { fetchImpl, calls } = fakeFetch([jsonResponse({ code: 0, data: {} })]);
    const client = new BilibiliHttpClient({
      fetchImpl,
      wbiKeysProvider: () => Promise.resolve(wbiKeys),
    });

    await client.getJson('/x/search', { query: { keyword: 'test' }, requiresWbi: true });

    const url = new URL(calls[0]?.url ?? '');
    expect(url.searchParams.get('keyword')).toBe('test');
    expect(url.searchParams.get('w_rid')).toMatch(/^[0-9a-f]{32}$/);
    expect(url.searchParams.get('wts')).toBeTruthy();
  });

  it('bootstraps wbi keys from nav and caches them', async () => {
    const { fetchImpl, calls } = fakeFetch([
      jsonResponse({
        code: 0,
        data: {
          wbi_img: {
            img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
            sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
          },
        },
      }),
      jsonResponse({ code: 0, data: {} }),
      jsonResponse({ code: 0, data: {} }),
    ]);
    const client = new BilibiliHttpClient({ fetchImpl });

    await client.getJson('/x/search', { requiresWbi: true, query: { keyword: 'a' } });
    await client.getJson('/x/search', { requiresWbi: true, query: { keyword: 'b' } });

    expect(calls).toHaveLength(3);
    expect(calls[0]?.url).toContain('/x/web-interface/nav');
    expect(new URL(calls[1]?.url ?? '').searchParams.get('w_rid')).toMatch(/^[0-9a-f]{32}$/);
    expect(new URL(calls[2]?.url ?? '').searchParams.get('w_rid')).toMatch(/^[0-9a-f]{32}$/);
  });

  it('reports LOGIN_REQUIRED when nav has no wbi keys', async () => {
    const { fetchImpl } = fakeFetch([jsonResponse({ code: 0, data: {} })]);
    const client = new BilibiliHttpClient({ fetchImpl });
    await expect(
      client.getJson('/x/search', { requiresWbi: true }),
    ).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' });
  });

  it('returns response headers and posts form bodies', async () => {
    const { fetchImpl, calls } = fakeFetch([
      jsonResponse({ code: 0 }, { headers: { 'set-cookie': 'a=b' } }),
      jsonResponse({ code: 0, status: true }),
    ]);
    const client = new BilibiliHttpClient({
      fetchImpl,
      cookieProvider: () => 'SESSDATA=x',
    });

    const response = await client.getJsonWithHeaders('/x/test');
    expect(response.headers.get('set-cookie')).toContain('a=b');

    await client.postForm(
      '/login/exit/v2',
      { biliCSRF: 'csrf' },
      { baseUrl: 'https://passport.bilibili.com' },
    );
    expect(calls[1]?.init?.method).toBe('POST');
    expect(calls[1]?.init?.body).toBe('biliCSRF=csrf');
    const headers = calls[1]?.init?.headers as Record<string, string> | undefined;
    expect(headers?.['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(headers?.Cookie).toBe('SESSDATA=x');
  });

  it('rejects non-bilibili base URLs', async () => {
    const client = new BilibiliHttpClient();
    await expect(
      client.getJson('/x/test', { baseUrl: 'https://evil.com' }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('maps API error codes', async () => {
    const { fetchImpl } = fakeFetch([jsonResponse({ code: -101, message: 'not logged in' })]);
    const client = new BilibiliHttpClient({ fetchImpl });
    await expect(client.getJson('/x/nav')).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' });
  });

  it('maps HTTP status errors', async () => {
    const { fetchImpl } = fakeFetch([jsonResponse({}, { status: 403 })]);
    const client = new BilibiliHttpClient({ fetchImpl, maxRetries: 0 });
    await expect(client.getJson('/x/nav')).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
  });

  it('bootstraps wbi keys from a logged-out nav response', async () => {
    const { fetchImpl, calls } = fakeFetch([
      jsonResponse({
        code: -101,
        message: '账号未登录',
        data: {
          wbi_img: {
            img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
            sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
          },
        },
      }),
      jsonResponse({ code: 0, data: {} }),
    ]);
    const client = new BilibiliHttpClient({ fetchImpl });

    await client.getJson('/x/player/wbi/playurl', { requiresWbi: true, query: { cid: 1 } });
    expect(calls).toHaveLength(2);
    expect(new URL(calls[1]?.url ?? '').searchParams.get('w_rid')).toMatch(/^[0-9a-f]{32}$/);
  });

  it('still throws expected API errors without an allow list', async () => {
    const { fetchImpl } = fakeFetch([jsonResponse({ code: -101, message: 'not logged in' })]);
    const client = new BilibiliHttpClient({ fetchImpl });
    await expect(client.getJson('/x/web-interface/nav')).rejects.toMatchObject({
      code: 'LOGIN_REQUIRED',
    });
  });

  it('retries once on 429 and honors Retry-After', async () => {
    const sleeps: number[] = [];
    const { fetchImpl, calls } = fakeFetch([
      jsonResponse({}, { status: 429, headers: { 'retry-after': '2' } }),
      jsonResponse({ code: 0, data: {} }),
    ]);
    const client = new BilibiliHttpClient({
      fetchImpl,
      sleep: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
    });

    await client.getJson('/x/test');
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([2000]);
  });

  it('retries network failures with backoff, then reports NETWORK_ERROR', async () => {
    const { fetchImpl, calls } = fakeFetch([
      new Error('boom'),
      new Error('boom'),
      new Error('boom'),
    ]);
    const client = new BilibiliHttpClient({
      fetchImpl,
      sleep: () => Promise.resolve(),
    });
    await expect(client.getJson('/x/test')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(calls).toHaveLength(3);
  });

  it('retries 5xx responses', async () => {
    const sleeps: number[] = [];
    const { fetchImpl, calls } = fakeFetch([
      new Response('bad', { status: 503 }),
      new Response('bad', { status: 502 }),
      jsonResponse({ code: 0, data: {} }),
    ]);
    const client = new BilibiliHttpClient({
      fetchImpl,
      sleep: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
    });
    await client.getJson('/x/test');
    expect(calls).toHaveLength(3);
    expect(sleeps).toHaveLength(2);
    expect(sleeps[0]).toBeGreaterThanOrEqual(240);
    expect(sleeps[0]).toBeLessThanOrEqual(360);
  });

  it('gives up after retryable responses are exhausted', async () => {
    const { fetchImpl, calls } = fakeFetch([
      new Response('', { status: 500 }),
      new Response('', { status: 500 }),
      new Response('', { status: 500 }),
    ]);
    const client = new BilibiliHttpClient({ fetchImpl, sleep: () => Promise.resolve() });
    await expect(client.getJson('/x/test')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(calls).toHaveLength(3);
  });

  it('does not retry non-retryable responses', async () => {
    const { fetchImpl, calls } = fakeFetch([new Response('', { status: 404 })]);
    const client = new BilibiliHttpClient({ fetchImpl, sleep: () => Promise.resolve() });
    await expect(client.getJson('/x/test')).rejects.toMatchObject({ code: 'VIDEO_NOT_FOUND' });
    expect(calls).toHaveLength(1);
  });

  it('reports an external abort as PLAYBACK_ABORTED without retrying', async () => {
    const controller = new AbortController();
    const { fetchImpl, calls } = fakeFetch([new DOMException('aborted', 'AbortError')]);
    const client = new BilibiliHttpClient({ fetchImpl });
    controller.abort();

    await expect(
      client.getJson('/x/test', { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'PLAYBACK_ABORTED' });
    expect(calls).toHaveLength(1);
  });

  it('rejects protocol-relative paths', async () => {
    const client = new BilibiliHttpClient();
    await expect(client.getJson('//evil.com/x')).rejects.toBeInstanceOf(PlayerError);
  });
});

describe('retry helpers', () => {
  it('parses Retry-After seconds and caps them', () => {
    expect(parseRetryAfter('2')).toBe(2000);
    expect(parseRetryAfter('0')).toBe(0);
    expect(parseRetryAfter('999')).toBe(5000);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('not-a-date')).toBeNull();
  });

  it('backs off exponentially with jitter and a cap', () => {
    expect(backoffDelay(1, () => 0.5)).toBe(300);
    expect(backoffDelay(2, () => 0.5)).toBe(600);
    expect(backoffDelay(10, () => 0.5)).toBe(5000);
    expect(backoffDelay(1, () => 0)).toBe(240);
    expect(backoffDelay(1, () => 1)).toBe(360);
  });
});
