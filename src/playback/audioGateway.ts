import { createReadStream } from 'node:fs';
import { lookup } from 'node:dns/promises';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { PlayerError } from '../domain/errors';
import { DEFAULT_USER_AGENT, type FetchLike } from '../providers/bilibili/bilibiliHttpClient';
import { AudioSession, type AudioSessionTranscode } from './audioSession';
import { FfmpegTranscoder, type FfmpegSpawn } from './ffmpegTranscoder';
import type { MediaCacheEntry, MediaCachePort, MediaCacheWriter } from './mediaCache';
import { parseByteRange } from './rangeRequest';
import {
  isAllowedWebviewOrigin,
  isAllowedGatewayMethod,
  isValidGatewayHost,
  parseGatewayRoute,
} from './requestPolicy';
import {
  AUDIO_UPSTREAM_HOSTS,
  COVER_UPSTREAM_HOSTS,
  assertPublicAddresses,
  parseUpstreamUrl,
  resolveRedirect,
} from './upstreamPolicy';

const MAX_REDIRECTS = 3;

export interface AudioGatewayOptions {
  upstreamFetch?: FetchLike;
  resolveHost?: (hostname: string) => Promise<string[]>;
  maxSessions?: number;
  maxCoverSessions?: number;
  userAgent?: string;
  referer?: string;
  logger?: (message: string) => void;
  ffmpegSpawn?: FfmpegSpawn;
  mediaCache?: MediaCachePort;
}

export interface RegisteredResource {
  token: string;
  path: string;
  url: string;
}

export interface MediaSource {
  url: string;
  backupUrls?: readonly string[];
  /** Overrides the upstream content type, e.g. audio/mp4. */
  contentType?: string;
}

/** Loopback-only proxy that feeds the webview audio element and cover images. */
export class AudioGateway {
  private readonly upstreamFetch: FetchLike;
  private readonly resolveHost: (hostname: string) => Promise<string[]>;
  private readonly maxSessions: number;
  private readonly maxCoverSessions: number;
  private readonly userAgent: string;
  private readonly referer: string;
  private readonly logger: (message: string) => void;
  private readonly ffmpegSpawn: FfmpegSpawn | undefined;
  private readonly mediaCache: MediaCachePort | undefined;

  private server: http.Server | null = null;
  private port = 0;
  private readonly sessions = new Map<string, AudioSession>();

  constructor(options: AudioGatewayOptions = {}) {
    this.upstreamFetch = options.upstreamFetch ?? fetch;
    this.resolveHost = options.resolveHost ?? defaultResolveHost;
    this.maxSessions = Math.max(1, options.maxSessions ?? 4);
    this.maxCoverSessions = Math.max(1, options.maxCoverSessions ?? 128);
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.referer = options.referer ?? 'https://www.bilibili.com/';
    this.logger = options.logger ?? (() => undefined);
    this.ffmpegSpawn = options.ffmpegSpawn;
    this.mediaCache = options.mediaCache;
  }

  get isRunning(): boolean {
    return this.server !== null;
  }

  get runningPort(): number {
    return this.port;
  }

  async start(): Promise<number> {
    if (this.server) {
      return this.port;
    }
    const server = http.createServer((request, response) => {
      void this.handle(request, response);
    });
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => {
        reject(error);
      };
      server.once('error', onError);
      server.listen(0, '127.0.0.1', () => {
        server.off('error', onError);
        resolve();
      });
    });
    const address = server.address() as AddressInfo;
    this.server = server;
    this.port = address.port;
    return this.port;
  }

  registerMedia(
    source: MediaSource,
    options: {
      transcode?: AudioSessionTranscode;
      cacheKey?: string;
      contentType?: string;
    } = {},
  ): RegisteredResource {
    this.assertRunning();
    parseUpstreamUrl(source.url, AUDIO_UPSTREAM_HOSTS);
    const contentType = normalizeContentType(options.contentType);
    const session = new AudioSession({
      kind: 'media',
      sourceUrl: source.url,
      backupUrls: source.backupUrls ?? [],
      ...(options.transcode ? { transcode: options.transcode } : {}),
      ...(options.cacheKey ? { cacheKey: options.cacheKey } : {}),
      ...(contentType ? { contentType } : {}),
    });
    return this.addSession(session);
  }

  registerCover(coverUrl: string): RegisteredResource {
    this.assertRunning();
    parseUpstreamUrl(coverUrl, COVER_UPSTREAM_HOSTS);
    return this.addSession(new AudioSession({ kind: 'cover', sourceUrl: coverUrl }));
  }

  disposeSession(token: string): void {
    const session = this.sessions.get(token);
    if (!session) {
      return;
    }
    this.sessions.delete(token);
    session.dispose();
  }

  disposeAll(): void {
    for (const session of this.sessions.values()) {
      session.dispose();
    }
    this.sessions.clear();
  }

  async stop(): Promise<void> {
    this.disposeAll();
    const server = this.server;
    this.server = null;
    this.port = 0;
    if (!server) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
      server.closeAllConnections();
    });
  }

  private addSession(session: AudioSession): RegisteredResource {
    const sessions = [...this.sessions.values()];
    if (session.kind === 'media') {
      const mediaCount = sessions.filter((entry) => entry.kind === 'media').length;
      if (mediaCount >= this.maxSessions) {
        throw new PlayerError('GATEWAY_ERROR', '音频会话数量已达上限。');
      }
    } else {
      const covers = sessions.filter((entry) => entry.kind === 'cover');
      if (covers.length >= this.maxCoverSessions) {
        const oldest = covers[0];
        if (oldest) {
          this.disposeSession(oldest.token);
        }
      }
    }
    this.sessions.set(session.token, session);
    const resourcePath = `/${session.kind}/${session.token}`;
    return {
      token: session.token,
      path: resourcePath,
      url: `http://127.0.0.1:${this.port}${resourcePath}`,
    };
  }

  private assertRunning(): void {
    if (!this.server) {
      throw new PlayerError('GATEWAY_ERROR', '音频网关尚未启动。');
    }
  }

  private async handle(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
    try {
      if (!isValidGatewayHost(request.headers.host, this.port)) {
        this.respond(response, 403);
        return;
      }
      if (request.method === 'OPTIONS') {
        this.applyCors(request, response);
        response.statusCode = 204;
        response.setHeader('Access-Control-Allow-Headers', 'Range');
        response.setHeader('Access-Control-Max-Age', '600');
        response.end();
        return;
      }
      if (!isAllowedGatewayMethod(request.method)) {
        response.setHeader('Allow', 'GET, HEAD');
        this.respond(response, 405);
        return;
      }
      const route = parseGatewayRoute(request.url);
      if (!route) {
        this.respond(response, 404);
        return;
      }
      const session = this.sessions.get(route.token);
      if (!session || session.kind !== route.kind || !session.isToken(route.token)) {
        this.respond(response, 404);
        return;
      }

      if (session.kind === 'cover' || session.kind === 'media') {
        this.applyCors(request, response);
      }

      const requestController = new AbortController();
      const onClientClose = (): void => {
        if (!response.writableEnded) {
          requestController.abort(new Error('client closed'));
        }
      };
      const onSessionDisposed = (): void => {
        requestController.abort(new Error('session disposed'));
      };
      response.on('close', onClientClose);
      session.signal.addEventListener('abort', onSessionDisposed, { once: true });

      try {
        await this.proxy(request, response, session, requestController.signal);
      } finally {
        response.off('close', onClientClose);
        session.signal.removeEventListener('abort', onSessionDisposed);
      }
    } catch (error) {
      if (!response.headersSent) {
        this.respond(response, 502);
      } else {
        response.destroy();
      }
      const code = error instanceof PlayerError ? error.code : 'GATEWAY_ERROR';
      this.logger(`gateway request failed: ${code}`);
    }
  }

  private async proxy(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    session: AudioSession,
    signal: AbortSignal,
  ): Promise<void> {
    if (session.transcode) {
      await this.proxyTranscoded(request, response, session, signal);
      return;
    }

    if (session.cacheKey && this.mediaCache) {
      const cached = this.mediaCache.lookup(session.cacheKey);
      if (cached) {
        await this.serveCached(request, response, cached);
        return;
      }
    }

    const allowed =
      session.kind === 'media' ? AUDIO_UPSTREAM_HOSTS : COVER_UPSTREAM_HOSTS;
    const range = request.headers.range;
    const upstream = await this.fetchUpstream(session.sourceUrl, {
      allowed,
      range,
      signal,
    });

    if (!upstream.ok) {
      this.respond(response, upstream.status === 404 ? 404 : 502);
      return;
    }

    response.statusCode = upstream.status;
    for (const name of [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified',
    ]) {
      const value = upstream.headers.get(name);
      if (value) {
        response.setHeader(name, value);
      }
    }
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Cache-Control',
      session.kind === 'media' ? 'no-store' : 'private, max-age=3600',
    );
    if (session.contentType) {
      response.setHeader('Content-Type', session.contentType);
    }

    if (request.method === 'HEAD' || !upstream.body) {
      response.end();
      return;
    }

    const cache = this.mediaCache;
    const cacheKey = session.cacheKey;
    if (
      cache &&
      cacheKey &&
      request.method === 'GET' &&
      upstream.ok &&
      (upstream.status === 200 || isCompleteContentRange(upstream))
    ) {
      await this.proxyAndCache(
        response,
        upstream,
        cache,
        cacheKey,
        session.contentType ?? undefined,
      );
      return;
    }

    await pipeline(Readable.fromWeb(upstream.body), response);
  }

  private async serveCached(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    entry: MediaCacheEntry,
  ): Promise<void> {
    const size = entry.sizeBytes;
    const range = parseByteRange(request.headers.range, size);
    if (range === 'invalid') {
      response.statusCode = 416;
      response.setHeader('Content-Range', `bytes */${size}`);
      response.end();
      return;
    }

    response.setHeader('Content-Type', entry.mimeType ?? 'application/octet-stream');
    response.setHeader('Accept-Ranges', 'bytes');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');

    if (range) {
      response.statusCode = 206;
      response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
      response.setHeader('Content-Length', String(range.end - range.start + 1));
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      await pipeline(
        createReadStream(entry.filePath, { start: range.start, end: range.end }),
        response,
      );
      return;
    }

    response.statusCode = 200;
    response.setHeader('Content-Length', String(size));
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    await pipeline(createReadStream(entry.filePath), response);
  }

  /** Writes to the cache while streaming to the webview; only complete bodies commit. */
  private async proxyAndCache(
    response: http.ServerResponse,
    upstream: Response,
    cache: MediaCachePort,
    key: string,
    contentType: string | undefined,
  ): Promise<void> {
    const body = upstream.body;
    if (!body) {
      response.end();
      return;
    }
    const mimeType = contentType ?? upstream.headers.get('content-type') ?? undefined;
    const writer = await cache.beginWrite(key, mimeType);
    const tee = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        writer.write(chunk);
        callback(null, chunk);
      },
    });

    try {
      await pipeline(Readable.fromWeb(body), tee, response);
      await writer.commit();
    } catch (error) {
      await writer.abort();
      throw error;
    }
  }

  private async proxyTranscoded(
    request: http.IncomingMessage,
    response: http.ServerResponse,
    session: AudioSession,
    signal: AbortSignal,
  ): Promise<void> {
    const transcode = session.transcode;
    if (!transcode) {
      return;
    }

    const startSeconds = transcode.startSeconds ?? 0;
    const cacheKey =
      session.cacheKey && startSeconds === 0 ? `${session.cacheKey}:mp3` : null;
    if (cacheKey && this.mediaCache) {
      const cached = this.mediaCache.lookup(cacheKey);
      if (cached) {
        await this.serveCached(request, response, cached);
        return;
      }
    }

    if (request.method === 'HEAD') {
      this.setTranscodeHeaders(response);
      response.end();
      return;
    }
    if (!session.tryBeginStream()) {
      this.respond(response, 429);
      return;
    }

    let transcoder: FfmpegTranscoder | null = null;
    let writer: MediaCacheWriter | null = null;
    try {
      const upstream = await this.fetchUpstream(session.sourceUrl, {
        allowed: AUDIO_UPSTREAM_HOSTS,
        range: undefined,
        signal,
      });
      if (!upstream.ok || !upstream.body) {
        this.respond(response, 502);
        return;
      }

      transcoder = new FfmpegTranscoder({
        ffmpegPath: transcode.ffmpegPath,
        ...(this.ffmpegSpawn ? { spawnImpl: this.ffmpegSpawn } : {}),
        onStderr: (text) => {
          if (text) {
            this.logger(`ffmpeg: ${text}`);
          }
        },
        ...(transcode.bitrateKbps !== undefined || startSeconds > 0
          ? {
              transcodeOptions: {
                ...(transcode.bitrateKbps !== undefined
                  ? { bitrateKbps: transcode.bitrateKbps }
                  : {}),
                ...(startSeconds > 0 ? { startSeconds } : {}),
              },
            }
          : {}),
      });
      const streams = transcoder.start();
      if (cacheKey && this.mediaCache) {
        writer = await this.mediaCache.beginWrite(cacheKey, 'audio/mpeg');
      }
      const cacheWriter = writer;
      const tee = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          cacheWriter?.write(chunk);
          callback(null, chunk);
        },
      });
      this.setTranscodeHeaders(response);

      const onClose = (): void => {
        transcoder?.dispose();
      };
      response.on('close', onClose);
      try {
        await Promise.all([
          pipeline(Readable.fromWeb(upstream.body), streams.stdin),
          pipeline(streams.stdout, tee, response),
        ]);
        await writer?.commit();
      } catch (error) {
        await writer?.abort();
        throw error;
      } finally {
        response.off('close', onClose);
      }
    } finally {
      transcoder?.dispose();
      session.endStream();
    }
  }

  private setTranscodeHeaders(response: http.ServerResponse): void {
    response.statusCode = 200;
    response.setHeader('Content-Type', 'audio/mpeg');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Accept-Ranges', 'none');
    response.setHeader('X-Content-Type-Options', 'nosniff');
  }

  private async fetchUpstream(
    sourceUrl: string,
    options: { allowed: readonly string[]; range: string | undefined; signal: AbortSignal },
  ): Promise<Response> {
    let current = parseUpstreamUrl(sourceUrl, options.allowed);

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      await this.assertHostSafe(current.hostname);

      const headers: Record<string, string> = {
        'User-Agent': this.userAgent,
        Referer: this.referer,
      };
      if (options.range) {
        headers.Range = options.range;
      }

      const response = await this.upstreamFetchWithRetry(current.toString(), {
        headers,
        signal: options.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new PlayerError('GATEWAY_ERROR', '上游重定向缺少目标地址。');
        }
        current = resolveRedirect(current, location, options.allowed);
        continue;
      }
      return response;
    }

    throw new PlayerError('GATEWAY_ERROR', '上游重定向次数过多。');
  }

  private async assertHostSafe(hostname: string): Promise<void> {
    const addresses = await this.resolveHost(hostname);
    assertPublicAddresses(addresses);
  }

  /** One retry for transient upstream failures (network error or 502/503/504). */
  private async upstreamFetchWithRetry(
    url: string,
    init: { headers: Record<string, string>; signal: AbortSignal },
  ): Promise<Response> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= 1; attempt += 1) {
      if (init.signal.aborted) {
        throw new PlayerError('PLAYBACK_ABORTED', '上游请求已取消。');
      }
      try {
        const response = await this.upstreamFetch(url, {
          method: 'GET',
          headers: init.headers,
          redirect: 'manual',
          signal: init.signal,
        });
        if (
          attempt === 0 &&
          (response.status === 502 || response.status === 503 || response.status === 504)
        ) {
          await response.body?.cancel();
          await this.sleep(250);
          continue;
        }
        return response;
      } catch (error) {
        lastError = error;
        if (init.signal.aborted) {
          throw error;
        }
        if (attempt === 0) {
          await this.sleep(250);
          continue;
        }
        throw error;
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new PlayerError('GATEWAY_ERROR', '上游请求失败。');
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  private applyCors(
    request: http.IncomingMessage,
    response: http.ServerResponse,
  ): void {
    const origin = request.headers.origin;
    if (isAllowedWebviewOrigin(origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
      response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD');
    }
  }

  private respond(response: http.ServerResponse, status: number): void {
    response.statusCode = status;
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.end(http.STATUS_CODES[status] ?? '');
  }
}

async function defaultResolveHost(hostname: string): Promise<string[]> {
  const records = await lookup(hostname, { all: true });
  return records.map((record) => record.address);
}

function normalizeContentType(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim().toLowerCase();
  return /^[a-z]+\/[a-z0-9.+-]+$/.test(trimmed) && trimmed.length <= 100 ? trimmed : undefined;
}

/** True for `206` responses that actually contain the whole file. */
function isCompleteContentRange(response: Response): boolean {
  const value = response.headers.get('content-range');
  if (!value) {
    return false;
  }
  const match = /^bytes\s+0-(\d+)\/(\d+)$/i.exec(value.trim());
  if (!match) {
    return false;
  }
  const end = Number(match[1]);
  const total = Number(match[2]);
  return Number.isFinite(end) && Number.isFinite(total) && end === total - 1;
}
