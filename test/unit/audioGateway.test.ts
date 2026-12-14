import * as http from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioGateway, type AudioGatewayOptions } from '../../src/playback/audioGateway';
import type { FfmpegChild } from '../../src/playback/ffmpegTranscoder';
import type {
  MediaCacheEntry,
  MediaCachePort,
  MediaCacheWriter,
} from '../../src/playback/mediaCache';
import { DiskMediaCache } from '../../src/playback/mediaCache';
import type { FetchLike } from '../../src/providers/bilibili/bilibiliHttpClient';

interface Captured {
  url: string;
  headers: Record<string, string>;
}

interface GatewayResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

function request(
  port: number,
  path: string,
  options: { method?: string; headers?: Record<string, string> } = {},
): Promise<GatewayResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: options.method ?? 'GET',
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function upstream(): { calls: Captured[]; fetchImpl: FetchLike } {
  const calls: Captured[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, headers });
    if (headers.Range) {
      return Promise.resolve(
        new Response('234', {
          status: 206,
          headers: {
            'content-type': 'audio/mp4',
            'content-range': 'bytes 2-4/10',
            'accept-ranges': 'bytes',
          },
        }),
      );
    }
    return Promise.resolve(
      new Response('0123456789', {
        status: 200,
        headers: { 'content-type': 'audio/mp4', 'accept-ranges': 'bytes' },
      }),
    );
  };
  return { calls, fetchImpl };
}

const gateways: AudioGateway[] = [];

class FakeFfmpegChild implements FfmpegChild {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  killed: Array<NodeJS.Signals | undefined> = [];

  constructor() {
    this.stdin.pipe(this.stdout);
  }

  kill(signal?: NodeJS.Signals): boolean {
    this.killed.push(signal);
    return true;
  }

  onExit(): void {
    // The gateway only needs exit notifications for logging.
  }
}

async function startGateway(options: AudioGatewayOptions = {}): Promise<{
  gateway: AudioGateway;
  port: number;
}> {
  const gateway = new AudioGateway({
    resolveHost: () => Promise.resolve(['93.184.216.34']),
    ...options,
  });
  gateways.push(gateway);
  const port = await gateway.start();
  return { gateway, port };
}

class FakeCache implements MediaCachePort {
  entries = new Map<string, MediaCacheEntry>();
  writes: Array<{ key: string; chunks: Buffer[]; committed: boolean }> = [];

  lookup(key: string): MediaCacheEntry | null {
    return this.entries.get(key) ?? null;
  }

  touch(): void {
    // not needed in tests
  }

  beginWrite(key: string, mimeType?: string): Promise<MediaCacheWriter> {
    const record = { key, chunks: [] as Buffer[], committed: false };
    this.writes.push(record);
    return Promise.resolve({
      write: (chunk: Buffer): boolean => {
        record.chunks.push(Buffer.from(chunk));
        return true;
      },
      commit: (): Promise<void> => {
        record.committed = true;
        this.entries.set(key, {
          key,
          filePath: '/fake',
          ...(mimeType ? { mimeType } : {}),
          sizeBytes: Buffer.concat(record.chunks).length,
          lastAccess: 0,
        });
        return Promise.resolve();
      },
      abort: (): Promise<void> => {
        record.committed = false;
        return Promise.resolve();
      },
    });
  }

  remove(key: string): Promise<void> {
    this.entries.delete(key);
    return Promise.resolve();
  }
}

const tempDirs: string[] = [];

async function tempFile(content: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'bm-gateway-'));
  tempDirs.push(directory);
  const file = join(directory, 'audio.bin');
  await writeFile(file, content);
  return file;
}

afterEach(async () => {
  for (const directory of tempDirs.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

afterEach(async () => {
  for (const gateway of gateways.splice(0)) {
    await gateway.stop();
  }
});

describe('AudioGateway', () => {
  it('binds to loopback on a random port', async () => {
    const { port } = await startGateway();
    expect(port).toBeGreaterThan(0);
  });

  it('streams media with upstream headers but no cookie', async () => {
    const { calls, fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });

    const response = await request(port, resource.path);
    expect(response.status).toBe(200);
    expect(response.body.toString()).toBe('0123456789');
    expect(response.headers['content-type']).toBe('audio/mp4');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(calls[0]?.url).toBe('https://upos.example.bilivideo.com/a.m4s');
    expect(calls[0]?.headers.Referer).toBe('https://www.bilibili.com/');
    expect(calls[0]?.headers.Cookie).toBeUndefined();
  });

  it('overrides the upstream media content type', async () => {
    const fetchImpl: FetchLike = () =>
      Promise.resolve(
        new Response('bytes', { status: 200, headers: { 'content-type': 'video/mp4' } }),
      );
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { contentType: 'audio/mp4' },
    );
    const response = await request(port, resource.path);
    expect(response.headers['content-type']).toBe('audio/mp4');
  });

  it('forwards Range requests', async () => {
    const { calls, fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });

    const response = await request(port, resource.path, { headers: { Range: 'bytes=2-4' } });
    expect(response.status).toBe(206);
    expect(response.headers['content-range']).toBe('bytes 2-4/10');
    expect(response.body.toString()).toBe('234');
    expect(calls[0]?.headers.Range).toBe('bytes=2-4');
  });

  it('answers HEAD without a body', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });

    const response = await request(port, resource.path, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(0);
  });

  it('rejects unknown tokens with 404', async () => {
    const { fetchImpl } = upstream();
    const { port } = await startGateway({ upstreamFetch: fetchImpl });
    const response = await request(port, `/media/${'A'.repeat(43)}`);
    expect(response.status).toBe(404);
  });

  it('rejects a foreign Host header', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });
    const response = await request(port, resource.path, {
      headers: { Host: `localhost:${port}` },
    });
    expect(response.status).toBe(403);
  });

  it('rejects non-GET/HEAD methods', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });
    const response = await request(port, resource.path, { method: 'POST' });
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('GET, HEAD');
  });

  it('only exposes CORS for media requests from the webview', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });

    const allowed = await request(port, resource.path, {
      headers: { Origin: 'vscode-webview://abc' },
    });
    expect(allowed.headers['access-control-allow-origin']).toBe('vscode-webview://abc');

    const denied = await request(port, resource.path, {
      headers: { Origin: 'https://evil.com' },
    });
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();

    const preflight = await request(port, resource.path, {
      method: 'OPTIONS',
      headers: {
        Origin: 'vscode-webview://abc',
        'Access-Control-Request-Headers': 'range',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('vscode-webview://abc');
    expect(preflight.headers['access-control-allow-headers']).toBe('Range');
  });

  it('only exposes CORS for cover requests from the webview', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const cover = gateway.registerCover('https://i0.hdslb.com/cover.jpg');

    const withOrigin = await request(port, cover.path, {
      headers: { Origin: 'vscode-webview://abc' },
    });
    expect(withOrigin.headers['access-control-allow-origin']).toBe('vscode-webview://abc');
    expect(withOrigin.headers['cache-control']).toBe('private, max-age=3600');

    const withoutOrigin = await request(port, cover.path, {
      headers: { Origin: 'https://evil.com' },
    });
    expect(withoutOrigin.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns 404 after a session is disposed', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });
    gateway.disposeSession(resource.token);
    const response = await request(port, resource.path);
    expect(response.status).toBe(404);
  });

  it('rejects non-allowlisted upstream hosts at registration', async () => {
    const { gateway } = await startGateway();
    expect(() => gateway.registerMedia({ url: 'https://evil.com/a.m4s' })).toThrow();
    expect(() => gateway.registerCover('https://evil.com/a.jpg')).toThrow();
  });

  it('blocks upstream hosts that resolve to private addresses', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({
      upstreamFetch: fetchImpl,
      resolveHost: () => Promise.resolve(['127.0.0.1']),
    });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });
    const response = await request(port, resource.path);
    expect(response.status).toBe(502);
  });

  it('retries a transient upstream failure', async () => {
    let calls = 0;
    const fetchImpl: FetchLike = () => {
      calls += 1;
      return calls === 1
        ? Promise.resolve(new Response('', { status: 503 }))
        : Promise.resolve(
            new Response('ok', { status: 200, headers: { 'content-type': 'audio/mp4' } }),
          );
    };
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });

    const response = await request(port, resource.path);
    expect(response.status).toBe(200);
    expect(response.body.toString()).toBe('ok');
    expect(calls).toBe(2);
  });

  it('revalidates redirect targets', async () => {    const fetchImpl: FetchLike = () =>
      Promise.resolve(
        new Response(null, { status: 302, headers: { location: 'https://evil.com/x' } }),
      );
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl });
    const resource = gateway.registerMedia({
      url: 'https://upos.example.bilivideo.com/a.m4s',
    });
    const response = await request(port, resource.path);
    expect(response.status).toBe(502);
  });

  it('enforces the session limit', async () => {
    const { gateway } = await startGateway({ maxSessions: 1 });
    gateway.registerMedia({ url: 'https://upos.example.bilivideo.com/a.m4s' });
    expect(() => gateway.registerMedia({ url: 'https://upos.example.bilivideo.com/b.m4s' })).toThrow();
  });

  it('evicts the oldest cover session over the cover limit', async () => {
    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({
      upstreamFetch: fetchImpl,
      maxCoverSessions: 1,
    });
    const first = gateway.registerCover('https://i0.hdslb.com/a.jpg');
    const second = gateway.registerCover('https://i0.hdslb.com/b.jpg');

    expect((await request(port, first.path)).status).toBe(404);
    expect((await request(port, second.path)).status).toBe(200);
  });
});

describe('AudioGateway caching', () => {
  it('writes a complete upstream response to the cache', async () => {
    const { fetchImpl } = upstream();
    const cache = new FakeCache();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl, mediaCache: cache });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { cacheKey: 'track:quality' },
    );

    const response = await request(port, resource.path);
    expect(response.body.toString()).toBe('0123456789');
    expect(cache.writes).toHaveLength(1);
    expect(cache.writes[0]?.committed).toBe(true);
    expect(Buffer.concat(cache.writes[0]?.chunks ?? []).toString()).toBe('0123456789');
  });

  it('serves a cached file with range support', async () => {
    const file = await tempFile('0123456789');
    const cache = new FakeCache();
    cache.entries.set('track:quality', {
      key: 'track:quality',
      filePath: file,
      mimeType: 'audio/mp4',
      sizeBytes: 10,
      lastAccess: 0,
    });
    const { gateway, port } = await startGateway({
      mediaCache: cache,
      upstreamFetch: () => Promise.reject(new Error('must not fetch')),
    });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { cacheKey: 'track:quality' },
    );

    const full = await request(port, resource.path);
    expect(full.status).toBe(200);
    expect(full.headers['accept-ranges']).toBe('bytes');
    expect(full.headers['content-length']).toBe('10');
    expect(full.body.toString()).toBe('0123456789');

    const ranged = await request(port, resource.path, { headers: { Range: 'bytes=2-4' } });
    expect(ranged.status).toBe(206);
    expect(ranged.headers['content-range']).toBe('bytes 2-4/10');
    expect(ranged.body.toString()).toBe('234');

    const invalid = await request(port, resource.path, { headers: { Range: 'bytes=99-' } });
    expect(invalid.status).toBe(416);
    expect(invalid.headers['content-range']).toBe('bytes */10');

    const head = await request(port, resource.path, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(head.body).toHaveLength(0);
  });

  it('does not cache partial range responses', async () => {
    const { fetchImpl } = upstream();
    const cache = new FakeCache();
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl, mediaCache: cache });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { cacheKey: 'track:quality' },
    );

    await request(port, resource.path, { headers: { Range: 'bytes=2-4' } });
    expect(cache.writes).toHaveLength(0);
  });

  it('caches a range response that contains the whole file', async () => {
    const cache = new FakeCache();
    const fetchImpl: FetchLike = () =>
      Promise.resolve(
        new Response('0123456789', {
          status: 206,
          headers: { 'content-type': 'audio/mp4', 'content-range': 'bytes 0-9/10' },
        }),
      );
    const { gateway, port } = await startGateway({ upstreamFetch: fetchImpl, mediaCache: cache });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { cacheKey: 'track:quality' },
    );

    await request(port, resource.path, { headers: { Range: 'bytes=0-' } });
    expect(cache.writes).toHaveLength(1);
    expect(cache.writes[0]?.committed).toBe(true);
  });
});

describe('AudioGateway transcoding', () => {
  it('pipes upstream audio through FFmpeg', async () => {
    const { calls, fetchImpl } = upstream();
    const spawnCalls: Array<{ command: string; args: readonly string[] }> = [];
    const { gateway, port } = await startGateway({
      upstreamFetch: fetchImpl,
      ffmpegSpawn: (command, args) => {
        spawnCalls.push({ command, args });
        return new FakeFfmpegChild();
      },
    });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { transcode: { ffmpegPath: '/usr/bin/ffmpeg' } },
    );

    const response = await request(port, resource.path);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('audio/mpeg');
    expect(response.headers['accept-ranges']).toBe('none');
    expect(response.body.toString()).toBe('0123456789');
    expect(spawnCalls[0]?.command).toBe('/usr/bin/ffmpeg');
    expect(spawnCalls[0]?.args).toContain('-vn');
    expect(calls[0]?.headers.Range).toBeUndefined();
  });

  it('passes the start position to FFmpeg', async () => {
    const { fetchImpl } = upstream();
    const spawnCalls: Array<readonly string[]> = [];
    const { gateway, port } = await startGateway({
      upstreamFetch: fetchImpl,
      ffmpegSpawn: (_command, args) => {
        spawnCalls.push(args);
        return new FakeFfmpegChild();
      },
    });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { transcode: { ffmpegPath: '/usr/bin/ffmpeg', startSeconds: 30 } },
    );
    await request(port, resource.path);

    const args = spawnCalls[0] ?? [];
    expect(args[args.indexOf('-ss') + 1]).toBe('30');
  });

  it('answers HEAD without spawning FFmpeg', async () => {    const { fetchImpl } = upstream();
    const spawnCalls: string[] = [];
    const { gateway, port } = await startGateway({
      upstreamFetch: fetchImpl,
      ffmpegSpawn: (command) => {
        spawnCalls.push(command);
        return new FakeFfmpegChild();
      },
    });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { transcode: { ffmpegPath: '/usr/bin/ffmpeg' } },
    );

    const response = await request(port, resource.path, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('audio/mpeg');
    expect(spawnCalls).toEqual([]);
  });

  it('caches transcoded output and serves it on the next request', async () => {
    const storage = await mkdtemp(join(tmpdir(), 'bm-transcode-cache-'));
    tempDirs.push(storage);
    const cache = new DiskMediaCache({ directory: storage, limitBytes: 1024 * 1024 });
    await cache.initialize();

    let fetches = 0;
    let spawns = 0;
    const { gateway, port } = await startGateway({
      upstreamFetch: () => {
        fetches += 1;
        if (fetches > 1) {
          return Promise.reject(new Error('must not fetch'));
        }
        return Promise.resolve(
          new Response('0123456789', {
            status: 200,
            headers: { 'content-type': 'audio/mp4' },
          }),
        );
      },
      ffmpegSpawn: () => {
        spawns += 1;
        return new FakeFfmpegChild();
      },
      mediaCache: cache,
    });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { transcode: { ffmpegPath: '/usr/bin/ffmpeg' }, cacheKey: 'track:quality' },
    );

    const first = await request(port, resource.path);
    expect(first.status).toBe(200);
    expect(first.headers['content-type']).toBe('audio/mpeg');
    expect(first.body.toString()).toBe('0123456789');

    await new Promise((resolve) => setTimeout(resolve, 50));

    const second = await request(port, resource.path);
    expect(second.status).toBe(200);
    expect(second.headers['content-type']).toBe('audio/mpeg');
    expect(second.body.toString()).toBe('0123456789');
    expect(fetches).toBe(1);
    expect(spawns).toBe(1);

    await cache.dispose();
  });

  it('reports an FFmpeg start failure as 502', async () => {    const { fetchImpl } = upstream();
    const { gateway, port } = await startGateway({
      upstreamFetch: fetchImpl,
      ffmpegSpawn: () => {
        throw new Error('ENOENT');
      },
    });
    const resource = gateway.registerMedia(
      { url: 'https://upos.example.bilivideo.com/a.m4s' },
      { transcode: { ffmpegPath: '/missing/ffmpeg' } },
    );

    const response = await request(port, resource.path);
    expect(response.status).toBe(502);
  });
});
