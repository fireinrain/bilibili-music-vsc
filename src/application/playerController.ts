import { PlayerError, toPlayerError } from '../domain/errors';
import { clamp } from '../storage/validation';
import type { PlayableItem, PlaybackStatus, QueueMode } from '../domain/models';
import type { PreparedPlayback, PlaybackPreparer } from './playbackOrchestrator';
import type { QueueView } from './queueService';

export interface QueuePort {
  readonly view: QueueView;
  play(index: number): QueueView;
  next(): number | null;
  previous(): number | null;
  autoNext(): number | null;
  setMode?(mode: QueueMode): QueueView;
}

export interface AudioOutput {
  play(
    mediaUrl: string,
    trackId: string,
    transcode?: 'wasm' | 'system' | 'none',
    startSeconds?: number,
  ): Promise<void>;
  pause(): void;
  resume(): Promise<void>;
  stop(): void;
  seek(seconds: number): void;
  setVolume(volume: number, muted: boolean): void;
  setSpeed(speed: number): void;
}

export interface PlayerPreferences {
  save(volume: number, muted: boolean, speed: number): void;
}

export interface PlayerView {
  status: PlaybackStatus;
  queue: QueueView;
  volume: number;
  muted: boolean;
  speed: number;
  positionSeconds: number;
  durationSeconds: number | null;
  canSeek: boolean;
  errorMessage: string | null;
}

export interface PlayerControllerOptions {
  queue: QueuePort;
  preparer: PlaybackPreparer;
  output: AudioOutput;
  preferences?: PlayerPreferences;
  onChange?: (view: PlayerView) => void;
  onTrackStarted?: (item: PlayableItem) => void;
  onTrackCompleted?: (itemId: string) => void;
  resumePosition?: (item: PlayableItem) => number | undefined;
  initial?: { volume?: number; muted?: boolean; speed?: number };
}

/** Coordinates queue, playback preparation and the webview audio element. */
export class PlayerController {
  private readonly queue: QueuePort;
  private readonly preparer: PlaybackPreparer;
  private readonly output: AudioOutput;
  private readonly preferences: PlayerPreferences | undefined;
  private readonly onChange: ((view: PlayerView) => void) | undefined;
  private readonly onTrackStarted: ((item: PlayableItem) => void) | undefined;
  private readonly onTrackCompleted: ((itemId: string) => void) | undefined;
  private readonly resumePosition: ((item: PlayableItem) => number | undefined) | undefined;

  private status: PlaybackStatus = 'idle';
  private volume: number;
  private muted: boolean;
  private speed: number;
  private positionSeconds = 0;
  private durationSeconds: number | null = null;
  private canSeek = true;
  private sourceSeekable = true;
  private transcodeActive = false;
  private pendingStartSeconds: number | null = null;
  private errorMessage: string | null = null;
  private requestId = 0;

  constructor(options: PlayerControllerOptions) {
    this.queue = options.queue;
    this.preparer = options.preparer;
    this.output = options.output;
    this.preferences = options.preferences;
    this.onChange = options.onChange;
    this.onTrackStarted = options.onTrackStarted;
    this.onTrackCompleted = options.onTrackCompleted;
    this.resumePosition = options.resumePosition;
    this.volume = clamp(options.initial?.volume ?? 0.7, 0, 1);
    this.muted = options.initial?.muted ?? false;
    this.speed = clamp(options.initial?.speed ?? 1, 0.25, 4);
  }

  get view(): PlayerView {
    return {
      status: this.status,
      queue: this.queue.view,
      volume: this.volume,
      muted: this.muted,
      speed: this.speed,
      positionSeconds: this.positionSeconds,
      durationSeconds: this.durationSeconds,
      canSeek: this.canSeek,
      errorMessage: this.errorMessage,
    };
  }

  async playTrack(index?: number): Promise<void> {
    if (index !== undefined) {
      this.queue.play(index);
    }
    const current = this.queue.view.currentItem;
    const requestId = ++this.requestId;
    if (!current) {
      this.pendingStartSeconds = null;
      this.status = 'idle';
      this.emit();
      return;
    }

    let startSeconds = this.pendingStartSeconds ?? this.resumePosition?.(current) ?? undefined;
    this.pendingStartSeconds = null;
    if (
      startSeconds !== undefined &&
      current.durationSeconds !== undefined &&
      startSeconds >= current.durationSeconds - 10
    ) {
      startSeconds = undefined;
    }

    this.status = 'resolving';
    this.errorMessage = null;
    this.emit();
    try {
      const prepared: PreparedPlayback = await this.preparer.prepare(
        current,
        startSeconds !== undefined ? { startSeconds } : {},
      );
      if (requestId !== this.requestId) {
        return;
      }
      this.durationSeconds = prepared.durationSeconds ?? current.durationSeconds ?? null;
      this.transcodeActive = prepared.transcode === 'system';
      this.sourceSeekable = prepared.seekable ?? true;
      this.canSeek = this.transcodeActive || this.sourceSeekable;
      this.positionSeconds = startSeconds ?? 0;
      this.status = 'loading';
      this.emit();

      await this.output.play(
        prepared.mediaUrl,
        prepared.trackId,
        prepared.transcode,
        prepared.startSeconds,
      );
      if (requestId !== this.requestId) {
        this.output.stop();
        return;
      }
      this.output.setVolume(this.volume, this.muted);
      this.output.setSpeed(this.speed);
      this.status = 'playing';
      this.emit();
      this.onTrackStarted?.(current);
    } catch (error) {
      const playerError = toPlayerError(error);
      if (playerError.code === 'PLAYBACK_ABORTED' || requestId !== this.requestId) {
        return;
      }
      this.errorMessage = playerError.message;
      this.status = 'error';
      this.emit();
    }
  }

  pause(): void {
    if (this.status !== 'playing' && this.status !== 'buffering') {
      return;
    }
    this.output.pause();
    this.status = 'paused';
    this.emit();
  }

  async resume(): Promise<void> {
    if (this.status !== 'paused') {
      return;
    }
    await this.output.resume();
    this.status = 'playing';
    this.emit();
  }

  async toggle(): Promise<void> {
    if (this.status === 'playing' || this.status === 'buffering') {
      this.pause();
      return;
    }
    if (this.status === 'paused') {
      await this.resume();
      return;
    }
    if (this.queue.view.currentItem) {
      await this.playTrack();
      return;
    }
    if (this.queue.view.items.length > 0) {
      await this.playTrack(0);
    }
  }

  async next(): Promise<void> {
    const index = this.queue.next();
    if (index === null) {
      this.status = 'ended';
      this.emit();
      return;
    }
    await this.playTrack();
  }

  async previous(): Promise<void> {
    const index = this.queue.previous();
    if (index === null) {
      return;
    }
    await this.playTrack();
  }

  async onEnded(): Promise<void> {
    const finished = this.queue.view.currentItem;
    if (finished) {
      this.onTrackCompleted?.(finished.id);
    }
    const index = this.queue.autoNext();
    if (index === null) {
      this.status = 'ended';
      this.emit();
      return;
    }
    await this.playTrack();
  }

  onError(error: unknown): void {
    const playerError = toPlayerError(error);
    if (playerError.code === 'PLAYBACK_ABORTED') {
      return;
    }
    this.errorMessage = playerError.message;
    this.status = 'error';
    this.emit();
  }

  /** Reflects the real <audio> state, which may differ from the requested state. */
  markPlaying(): void {
    if (this.status === 'playing') {
      return;
    }
    this.errorMessage = null;
    this.status = 'playing';
    this.emit();
  }

  markPaused(): void {
    if (this.status !== 'playing' && this.status !== 'buffering') {
      return;
    }
    this.status = 'paused';
    this.emit();
  }

  /** Runtime report from the audio element; never enables an unseekable source. */
  setSeekable(seekable: boolean): void {
    if (this.transcodeActive) {
      return;
    }
    const next = this.sourceSeekable ? seekable : false;
    if (this.canSeek === next) {
      return;
    }
    this.canSeek = next;
    this.emit();
  }

  onTimeUpdate(positionSeconds: number, durationSeconds: number): void {
    this.positionSeconds = Math.max(0, positionSeconds);
    if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
      this.durationSeconds = durationSeconds;
    }
    this.emit();
  }

  seek(seconds: number): void {
    if (this.transcodeActive) {
      if (!this.queue.view.currentItem || this.durationSeconds === null) {
        return;
      }
      const target = clamp(seconds, 0, this.durationSeconds);
      this.positionSeconds = target;
      this.pendingStartSeconds = target;
      this.emit();
      void this.playTrack();
      return;
    }
    if (!this.canSeek) {
      return;
    }
    const max = this.durationSeconds ?? seconds;
    const target = clamp(seconds, 0, max);
    this.positionSeconds = target;
    this.output.seek(target);
    this.emit();
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    if (this.volume > 0) {
      this.muted = false;
    }
    this.applyVolume();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.applyVolume();
  }

  setSpeed(speed: number): void {
    this.speed = clamp(speed, 0.25, 4);
    this.output.setSpeed(this.speed);
    this.persistPreferences();
    this.emit();
  }

  setMode(mode: QueueMode): void {
    this.queue.setMode?.(mode);
    this.emit();
  }

  stop(): void {
    this.requestId += 1;
    this.output.stop();
    this.status = 'idle';
    this.positionSeconds = 0;
    this.durationSeconds = null;
    this.canSeek = true;
    this.sourceSeekable = true;
    this.transcodeActive = false;
    this.errorMessage = null;
    this.emit();
  }

  dispose(): void {
    this.requestId += 1;
    this.output.stop();
    this.preparer.dispose();
  }

  private applyVolume(): void {
    this.output.setVolume(this.volume, this.muted);
    this.persistPreferences();
    this.emit();
  }

  private persistPreferences(): void {
    this.preferences?.save(this.volume, this.muted, this.speed);
  }

  private emit(): void {
    this.onChange?.(this.view);
  }
}

/** Guard for callers that want the webview-facing error shape. */
export function isAbortError(error: unknown): boolean {
  return error instanceof PlayerError && error.code === 'PLAYBACK_ABORTED';
}
