import { PlayerError, type PlayerErrorCode } from '../../domain/errors';
import { asRecord, mapApiCodeToErrorCode, readString } from './bilibiliSchemas';
import { extractWbiKey, signWbiQuery, type WbiParamValue } from './bilibiliWbiSigner';

export const BILIBILI_API_BASE = 'https://api.bilibili.com';
export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const WBI_KEYS_TTL_MS = 10 * 60 * 1000;

export interface WbiKeys {
  imgKey: string;
  subKey: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface BilibiliJsonResponse {
  json: Record<string, unknown>;
  headers: Headers;
}

export interface BilibiliHttpClientOptions {
  cookieProvider?: () => string | undefined;
  wbiKeysProvider?: () => Promise<WbiKeys>;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  userAgent?: string;
  baseUrl?: string;
  now?: () => number;
}

export interface BilibiliRequestOptions {
  query?: Readonly<Record<string, WbiParamValue>>;
  requiresWbi?: boolean;
  anonymous?: boolean;
  signal?: AbortSignal;
  headers?: Readonly<Record<string, string>>;
  baseUrl?: string;
  /** API codes that are expected and should not be thrown (e.g. nav -101). */
  allowApiCodes?: readonly number[];
}

export interface BilibiliJsonClient {
  getJson(path: string, options?: BilibiliRequestOptions): Promise<Record<string, unknown>>;
}

export interface BilibiliFullClient extends BilibiliJsonClient {
  getJsonWithHeaders(
    path: string,
    options?: BilibiliRequestOptions,
  ): Promise<BilibiliJsonResponse>;
  postForm(
    path: string,
    form: Readonly<Record<string, string>>,
    options?: BilibiliRequestOptions,
  ): Promise<Record<string, unknown>>;
}

const ERROR_MESSAGES: Readonly<Record<PlayerErrorCode, string>> = {
  INVALID_INPUT: '请求参数无效。',
  UNSUPPORTED_URL: '不支持的链接格式。',
  VIDEO_NOT_FOUND: '视频不存在或已被删除。',
  VIDEO_UNAVAILABLE: '视频当前不可用。',
  ACCESS_DENIED: '没有访问权限，或内容受地区/版权限制。',
  LOGIN_REQUIRED: '需要登录后才能继续。',
  API_NOT_ALLOWED: '该接口当前不可用。',
  RATE_LIMITED: '请求过于频繁，请稍后再试。',
  NETWORK_ERROR: '网络请求失败，请检查网络连接。',
  STREAM_EXPIRED: '播放地址已过期。',
  AUDIO_TRACK_NOT_FOUND: '没有可用音轨。',
  UNSUPPORTED_AUDIO_FORMAT: '当前音频格式不受支持。',
  FFMPEG_NOT_FOUND: '未找到 FFmpeg。',
  FFMPEG_START_FAILED: 'FFmpeg 启动失败。',
  FFMPEG_TRANSCODE_FAILED: '音频转码失败。',
  GATEWAY_ERROR: '本地音频服务出错。',
  PLAYBACK_ABORTED: '播放已取消。',
  UNKNOWN: '发生未知错误。',
};

function apiError(code: number): PlayerError {
  const mapped = mapApiCodeToErrorCode(code) as PlayerErrorCode;
  return new PlayerError(mapped, ERROR_MESSAGES[mapped] ?? ERROR_MESSAGES.UNKNOWN);
}

function statusError(status: number): PlayerError {
  if (status === 401 || status === 403) {
    return new PlayerError('ACCESS_DENIED', ERROR_MESSAGES.ACCESS_DENIED);
  }
  if (status === 404) {
    return new PlayerError('VIDEO_NOT_FOUND', ERROR_MESSAGES.VIDEO_NOT_FOUND);
  }
  if (status === 412 || status === 429) {
    return new PlayerError('RATE_LIMITED', ERROR_MESSAGES.RATE_LIMITED);
  }
  return new PlayerError('NETWORK_ERROR', ERROR_MESSAGES.NETWORK_ERROR);
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

/** Parses Retry-After as seconds or an HTTP date. */
export function parseRetryAfter(value: string | null): number | null {
  if (!value) {
    return null;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.min(5000, Math.max(0, seconds * 1000));
  }
  const date = Date.parse(value);
  if (Number.isFinite(date)) {
    return Math.min(5000, Math.max(0, date - Date.now()));
  }
  return null;
}

/** Exponential backoff with jitter, capped at 5s. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(5000, 300 * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (0.8 + random() * 0.4));
}

export class BilibiliHttpClient implements BilibiliFullClient {
  private readonly cookieProvider: () => string | undefined;
  private readonly wbiKeysProvider: (() => Promise<WbiKeys>) | undefined;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly userAgent: string;
  private readonly baseUrl: string;
  private readonly now: () => number;

  private cachedWbiKeys: WbiKeys | null = null;
  private wbiKeysFetchedAt = 0;
  private pendingWbiKeys: Promise<WbiKeys> | null = null;

  constructor(options: BilibiliHttpClientOptions = {}) {
    this.cookieProvider = options.cookieProvider ?? (() => undefined);
    this.wbiKeysProvider = options.wbiKeysProvider;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = Math.max(1000, options.timeoutMs ?? 15_000);
    this.maxRetries = Math.max(0, options.maxRetries ?? 2);
    this.sleep = options.sleep ?? defaultSleep;
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
    this.baseUrl = options.baseUrl ?? BILIBILI_API_BASE;
    this.now = options.now ?? Date.now;
  }

  async getJson(path: string, options: BilibiliRequestOptions = {}): Promise<Record<string, unknown>> {
    const { json } = await this.request('GET', path, options);
    return json;
  }

  getJsonWithHeaders(
    path: string,
    options: BilibiliRequestOptions = {},
  ): Promise<BilibiliJsonResponse> {
    return this.request('GET', path, options);
  }

  async postForm(
    path: string,
    form: Readonly<Record<string, string>>,
    options: BilibiliRequestOptions = {},
  ): Promise<Record<string, unknown>> {
    const body = new URLSearchParams(form).toString();
    const { json } = await this.request('POST', path, options, body);
    return json;
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    options: BilibiliRequestOptions,
    body?: string,
  ): Promise<BilibiliJsonResponse> {
    if (!path.startsWith('/') || path.startsWith('//')) {
      throw new PlayerError('INVALID_INPUT', '接口路径无效。');
    }

    const url = new URL(path, this.resolveBaseUrl(options.baseUrl));
    const query = { ...(options.query ?? {}) };
    if (options.requiresWbi) {
      const keys = await this.readWbiKeys(options.signal);
      const signed = signWbiQuery(query, keys.imgKey, keys.subKey);
      for (const [key, value] of Object.entries(signed)) {
        url.searchParams.set(key, value);
      }
    } else {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const cookie = options.anonymous ? undefined : this.cookieProvider();
    const headers: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': this.userAgent,
      Referer: 'https://www.bilibili.com/',
      Origin: 'https://www.bilibili.com',
      ...options.headers,
    };
    if (cookie) {
      headers.Cookie = cookie;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }

    let attempt = 0;
    for (;;) {
      try {
        const response = await this.fetchWithTimeout(url.toString(), {
          method,
          headers,
          body,
          signal: options.signal,
        });
        if (!response.ok) {
          if (RETRYABLE_STATUS.has(response.status) && attempt < this.maxRetries) {
            const retryAfter = parseRetryAfter(response.headers.get('retry-after'));
            await response.body?.cancel();
            attempt += 1;
            await this.sleep(retryAfter ?? backoffDelay(attempt));
            continue;
          }
          throw statusError(response.status);
        }
        return {
          json: await this.readJson(response, options.allowApiCodes),
          headers: response.headers,
        };
      } catch (error) {
        if (error instanceof PlayerError) {
          throw error;
        }
        if (options.signal?.aborted) {
          throw new PlayerError('PLAYBACK_ABORTED', ERROR_MESSAGES.PLAYBACK_ABORTED, {
            cause: error,
          });
        }
        if (attempt < this.maxRetries) {
          attempt += 1;
          await this.sleep(backoffDelay(attempt));
          continue;
        }
        throw new PlayerError('NETWORK_ERROR', ERROR_MESSAGES.NETWORK_ERROR, { cause: error });
      }
    }
  }

  private resolveBaseUrl(value: string | undefined): URL {
    let url: URL;
    try {
      url = new URL(value ?? this.baseUrl);
    } catch {
      throw new PlayerError('INVALID_INPUT', '接口地址无效。');
    }
    const host = url.hostname.toLowerCase();
    if (
      url.protocol !== 'https:' ||
      url.username !== '' ||
      url.password !== '' ||
      !(host === 'bilibili.com' || host.endsWith('.bilibili.com'))
    ) {
      throw new PlayerError('INVALID_INPUT', '接口地址不在允许的域名内。');
    }
    return url;
  }

  private readWbiKeys(signal?: AbortSignal): Promise<WbiKeys> {
    if (this.wbiKeysProvider) {
      return this.wbiKeysProvider().then((keys) => {
        if (!keys.imgKey || !keys.subKey) {
          throw new PlayerError('LOGIN_REQUIRED', ERROR_MESSAGES.LOGIN_REQUIRED);
        }
        return keys;
      });
    }

    if (this.cachedWbiKeys && this.now() - this.wbiKeysFetchedAt < WBI_KEYS_TTL_MS) {
      return Promise.resolve(this.cachedWbiKeys);
    }
    if (this.pendingWbiKeys) {
      return this.pendingWbiKeys;
    }

    const pending = this.fetchWbiKeys(signal).finally(() => {
      this.pendingWbiKeys = null;
    });
    this.pendingWbiKeys = pending;
    return pending;
  }

  private async fetchWbiKeys(signal?: AbortSignal): Promise<WbiKeys> {
    // nav returns -101 when logged out but still includes wbi_img.
    const json = await this.getJson('/x/web-interface/nav', {
      signal,
      allowApiCodes: [-101],
    });
    const data = asRecord(json.data);
    const wbi = data ? asRecord(data.wbi_img) : null;
    const imgUrl = wbi ? readString(wbi, 'img_url') : undefined;
    const subUrl = wbi ? readString(wbi, 'sub_url') : undefined;
    const keys: WbiKeys = {
      imgKey: extractWbiKey(imgUrl ?? ''),
      subKey: extractWbiKey(subUrl ?? ''),
    };
    if (!keys.imgKey || !keys.subKey) {
      throw new PlayerError('LOGIN_REQUIRED', ERROR_MESSAGES.LOGIN_REQUIRED);
    }
    this.cachedWbiKeys = keys;
    this.wbiKeysFetchedAt = this.now();
    return keys;
  }

  private async readJson(
    response: Response,
    allowApiCodes?: readonly number[],
  ): Promise<Record<string, unknown>> {
    const text = await response.text();
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch (error) {
      throw new PlayerError('NETWORK_ERROR', '接口返回了无法解析的数据。', { cause: error });
    }
    const record = asRecord(payload);
    if (!record) {
      throw new PlayerError('NETWORK_ERROR', '接口返回格式异常。');
    }
    const code = typeof record.code === 'number' ? record.code : -1;
    if (code !== 0 && !(allowApiCodes?.includes(code) ?? false)) {
      throw apiError(code);
    }
    return record;
  }

  private async fetchWithTimeout(
    url: string,
    init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
  ): Promise<Response> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('request timed out'));
    }, this.timeoutMs);
    const onAbort = (): void => {
      controller.abort(init.signal?.reason);
    };
    if (init.signal?.aborted) {
      controller.abort(init.signal.reason);
    }
    init.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      return await this.fetchImpl(url, {
        method: init.method,
        headers: init.headers,
        body: init.body,
        signal: controller.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new PlayerError('NETWORK_ERROR', '请求超时。', { cause: error });
      }
      throw error;
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener('abort', onAbort);
    }
  }
}
