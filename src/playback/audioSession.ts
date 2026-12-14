import { timingSafeEqual } from 'node:crypto';
import { createSessionToken, isSessionToken } from './sessionToken';

export type AudioSessionKind = 'media' | 'cover';

export interface AudioSessionTranscode {
  ffmpegPath: string;
  bitrateKbps?: number;
  startSeconds?: number;
}

export interface AudioSessionOptions {
  kind: AudioSessionKind;
  sourceUrl: string;
  backupUrls?: readonly string[];
  token?: string;
  transcode?: AudioSessionTranscode;
  cacheKey?: string;
  contentType?: string;
}

/** One host-only audio or cover resource. Tokens never leave the extension host. */
export class AudioSession {
  readonly kind: AudioSessionKind;
  readonly sourceUrl: string;
  readonly backupUrls: readonly string[];
  readonly token: string;
  readonly transcode: AudioSessionTranscode | null;
  readonly cacheKey: string | null;
  readonly contentType: string | null;

  private readonly controller = new AbortController();
  private disposed = false;
  private busy = false;

  constructor(options: AudioSessionOptions) {
    this.kind = options.kind;
    this.sourceUrl = options.sourceUrl;
    this.backupUrls = [...(options.backupUrls ?? [])];
    this.token = options.token ?? createSessionToken();
    this.transcode = options.transcode ?? null;
    this.cacheKey = options.cacheKey ?? null;
    this.contentType = options.contentType ?? null;
  }

  get isBusy(): boolean {
    return this.busy;
  }

  /** One transcode stream per session at a time. */
  tryBeginStream(): boolean {
    if (this.busy || this.disposed) {
      return false;
    }
    this.busy = true;
    return true;
  }

  endStream(): void {
    this.busy = false;
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  isToken(value: string): boolean {
    if (!isSessionToken(value) || value.length !== this.token.length) {
      return false;
    }
    return timingSafeEqual(Buffer.from(value), Buffer.from(this.token));
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.controller.abort(new Error('audio session disposed'));
  }
}
