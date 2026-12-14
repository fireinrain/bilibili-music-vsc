import { PlayerError, toPlayerError } from '../domain/errors';
import type { PlayableItem, PlaybackStatus } from '../domain/models';
import { PlaybackStateMachine, type PlaybackEvent } from '../domain/playbackStateMachine';

export interface ResolvedPlaybackSource {
  trackId: string;
  sourceUrl: string;
  backupUrls?: readonly string[];
  requiresTranscode: boolean;
  seekable: boolean;
  cacheKey?: string;
  mimeType?: string;
  durationSeconds?: number;
  startSeconds?: number;
}

export interface PreparedPlayback {
  trackId: string;
  mediaUrl: string;
  durationSeconds?: number;
  seekable?: boolean;
  transcode?: 'wasm' | 'system' | 'none';
  startSeconds?: number;
  dispose(): void;
}

export interface PrepareOptions {
  startSeconds?: number;
}

export interface PlaybackPreparer {
  prepare(item: PlayableItem, options?: PrepareOptions): Promise<PreparedPlayback>;
  dispose(): void;
}

export interface PlaybackOrchestratorEvents {
  onStatus?: (status: PlaybackStatus, trackId: string | null) => void;
  onPrepared?: (prepared: PreparedPlayback) => void;
  onError?: (error: PlayerError, trackId: string) => void;
}

export interface PlaybackOrchestratorOptions {
  resolveSource: (item: PlayableItem, signal: AbortSignal) => Promise<ResolvedPlaybackSource>;
  openSession: (source: ResolvedPlaybackSource) => PreparedPlayback | Promise<PreparedPlayback>;
  events?: PlaybackOrchestratorEvents;
}

/**
 * Resolves a track and opens its local audio session. A failed session open is
 * retried once with a fresh resolve (expired CDN URL); every older request is
 * aborted and its late result is ignored.
 */
export class PlaybackOrchestrator implements PlaybackPreparer {
  private readonly resolveSource: PlaybackOrchestratorOptions['resolveSource'];
  private readonly openSession: PlaybackOrchestratorOptions['openSession'];
  private readonly events: PlaybackOrchestratorEvents | undefined;
  private readonly machine = new PlaybackStateMachine();

  private controller: AbortController | null = null;
  private prepared: PreparedPlayback | null = null;
  private session = 0;
  private trackId: string | null = null;

  constructor(options: PlaybackOrchestratorOptions) {
    this.resolveSource = options.resolveSource;
    this.openSession = options.openSession;
    this.events = options.events;
  }

  async prepare(
    item: PlayableItem,
    options: PrepareOptions = {},
  ): Promise<PreparedPlayback> {
    this.cancelActive();
    this.session = this.machine.beginSession();
    const session = this.session;
    this.trackId = item.id;
    this.controller = new AbortController();
    const signal = this.controller.signal;
    this.dispatch('resolve');

    const withStart = (resolved: ResolvedPlaybackSource): ResolvedPlaybackSource =>
      options.startSeconds !== undefined && options.startSeconds > 0
        ? { ...resolved, startSeconds: options.startSeconds }
        : resolved;

    try {
      let source = withStart(await this.resolveSource(item, signal));
      this.ensureCurrent(session);
      this.dispatch('resolved');

      let opened: PreparedPlayback;
      try {
        opened = await this.openSession(source);
      } catch {
        source = withStart(await this.resolveSource(item, signal));
        this.ensureCurrent(session);
        opened = await this.openSession(source);
      }

      this.ensureCurrent(session);
      this.prepared = opened;
      this.dispatch('load');
      this.events?.onPrepared?.(opened);
      return opened;
    } catch (error) {
      const playerError = toPlayerError(error);
      if (session === this.session) {
        this.dispatch('fail');
        if (playerError.code !== 'PLAYBACK_ABORTED') {
          this.events?.onError?.(playerError, item.id);
        }
      }
      throw playerError;
    }
  }

  /** Feeds webview audio element events back into the state machine. */
  notify(event: 'started' | 'pause' | 'progress' | 'ended' | 'fail'): PlaybackStatus {
    return this.dispatch(event);
  }

  get status(): PlaybackStatus {
    return this.machine.status;
  }

  dispose(): void {
    this.session = this.machine.beginSession();
    this.trackId = null;
    this.cancelActive();
  }

  private cancelActive(): void {
    this.controller?.abort();
    this.controller = null;
    this.prepared?.dispose();
    this.prepared = null;
  }

  private ensureCurrent(session: number): void {
    if (session !== this.session) {
      throw new PlayerError('PLAYBACK_ABORTED', '播放请求已被新的请求取代。');
    }
  }

  private dispatch(event: PlaybackEvent): PlaybackStatus {
    const status = this.machine.dispatch(this.session, event);
    this.events?.onStatus?.(status, this.trackId);
    return status;
  }
}
