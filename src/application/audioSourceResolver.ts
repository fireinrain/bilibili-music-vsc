import { PlayerError } from '../domain/errors';
import type {
  AudioQualityPreference,
  PlayableItem,
  VideoMetadata,
  VideoPage,
} from '../domain/models';
import type { MediaProvider } from '../providers/mediaProvider';

export interface ResolvedAudioSource {
  trackId: string;
  sourceUrl: string;
  backupUrls: string[];
  requiresTranscode: boolean;
  seekable: boolean;
  cacheKey: string;
  mimeType?: string;
  durationSeconds?: number;
}

export interface AudioSourceResolver {
  resolve(
    item: PlayableItem,
    preference: AudioQualityPreference,
    signal: AbortSignal,
  ): Promise<ResolvedAudioSource>;
}

/** Turns a queue item into a short-lived DASH audio URL. */
export class BilibiliAudioSourceResolver implements AudioSourceResolver {
  private readonly provider: MediaProvider;

  constructor(provider: MediaProvider) {
    this.provider = provider;
  }

  async resolve(
    item: PlayableItem,
    preference: AudioQualityPreference,
    signal: AbortSignal,
  ): Promise<ResolvedAudioSource> {
    const video = await this.provider.resolveVideo(
      item.bvid
        ? { kind: 'bvid', value: item.bvid }
        : { kind: 'avid', value: String(item.aid) },
      signal,
    );
    const page = this.selectPage(video, item);
    const tracks = await this.provider.resolveAudioTracks(video, page, preference, signal);
    const track = tracks[0];
    if (!track) {
      throw new PlayerError('AUDIO_TRACK_NOT_FOUND', '没有可用音轨。');
    }

    const source: ResolvedAudioSource = {
      trackId: item.id,
      sourceUrl: track.sourceUrl,
      backupUrls: [...track.backupUrls],
      requiresTranscode: track.requiresTranscode,
      seekable: !track.requiresTranscode,
      cacheKey: `${item.id}:${track.id}`,
      mimeType: track.mimeType ?? (track.container === 'flac' ? 'audio/flac' : 'audio/mp4'),
    };
    const duration = page.durationSeconds ?? item.durationSeconds;
    if (duration !== undefined) {
      source.durationSeconds = duration;
    }
    return source;
  }

  private selectPage(video: VideoMetadata, item: PlayableItem): VideoPage {
    const wanted = item.page ?? 1;
    const page =
      video.pages.find((entry) => entry.pageNumber === wanted) ?? video.pages[0];
    if (!page) {
      throw new PlayerError('VIDEO_UNAVAILABLE', '没有可播放的分 P。');
    }
    return page;
  }
}
