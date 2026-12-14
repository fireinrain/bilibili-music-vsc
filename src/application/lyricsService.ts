import type { LyricsView } from '../../shared/protocol';
import { PlayerError } from '../domain/errors';
import type { PlayableItem, SubtitleTrack } from '../domain/models';

export interface LyricsSource {
  resolveSubtitles(item: PlayableItem, signal: AbortSignal): Promise<SubtitleTrack[]>;
  fetchLines(track: SubtitleTrack, signal: AbortSignal): Promise<string[]>;
}

export interface LyricsRecord {
  trackId: string;
  lines: string[];
  offsetMs: number;
}

export interface LyricsServiceOptions {
  source: LyricsSource;
  maxEntries?: number;
}

const MAX_OFFSET_MS = 30_000;

export function pickSubtitleTrack(tracks: readonly SubtitleTrack[]): SubtitleTrack | null {
  const preferred = ['zh-hans', 'zh-cn', 'zh', 'ai-zh'];
  for (const language of preferred) {
    const found = tracks.find((track) =>
      track.language.toLowerCase().startsWith(language),
    );
    if (found) {
      return found;
    }
  }
  return tracks[0] ?? null;
}

export function toLyricsView(record: LyricsRecord): LyricsView {
  return { trackId: record.trackId, lines: [...record.lines], offsetMs: record.offsetMs };
}

/** Loads and caches subtitle lyrics per track, with a user-adjustable offset. */
export class LyricsService {
  private readonly source: LyricsSource;
  private readonly maxEntries: number;
  private readonly cache = new Map<string, LyricsRecord>();

  constructor(options: LyricsServiceOptions) {
    this.source = options.source;
    this.maxEntries = Math.max(1, options.maxEntries ?? 50);
  }

  get(trackId: string): LyricsRecord | null {
    const record = this.cache.get(trackId);
    if (!record) {
      return null;
    }
    this.touch(record);
    return record;
  }

  async load(item: PlayableItem, signal: AbortSignal): Promise<LyricsRecord | null> {
    const cached = this.cache.get(item.id);
    if (cached) {
      this.touch(cached);
      return cached;
    }
    if (signal.aborted) {
      throw new PlayerError('PLAYBACK_ABORTED', '歌词加载已取消。');
    }

    const tracks = await this.source.resolveSubtitles(item, signal);
    const track = pickSubtitleTrack(tracks);
    if (!track) {
      return null;
    }
    if (signal.aborted) {
      throw new PlayerError('PLAYBACK_ABORTED', '歌词加载已取消。');
    }

    const lines = await this.source.fetchLines(track, signal);
    if (lines.length === 0) {
      return null;
    }

    const record: LyricsRecord = { trackId: item.id, lines, offsetMs: 0 };
    this.store(record);
    return record;
  }

  setOffset(trackId: string, offsetMs: number): LyricsRecord | null {
    const existing = this.cache.get(trackId);
    if (!existing) {
      return null;
    }
    const clamped = Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, Math.round(offsetMs)));
    const next: LyricsRecord = { ...existing, offsetMs: clamped };
    this.store(next);
    return next;
  }

  clear(): void {
    this.cache.clear();
  }

  private touch(record: LyricsRecord): void {
    this.cache.delete(record.trackId);
    this.cache.set(record.trackId, record);
  }

  private store(record: LyricsRecord): void {
    this.cache.delete(record.trackId);
    this.cache.set(record.trackId, record);
    while (this.cache.size > this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.cache.delete(oldest);
    }
  }
}
