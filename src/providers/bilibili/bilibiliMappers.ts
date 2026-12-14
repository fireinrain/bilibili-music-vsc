import { PlayerError } from '../../domain/errors';
import type {
  AudioQualityPreference,
  AudioTrackDescriptor,
  MediaInput,
  SearchResultItem,
  SearchUserItem,
  VideoMetadata,
  VideoPage,
} from '../../domain/models';
import type { FavoriteFolder } from '../mediaProvider';
import {
  asArray,
  asRecord,
  normalizeHttpUrl,
  readInt,
  readNumber,
  readString,
} from './bilibiliSchemas';

const QUALITY_LABELS: Readonly<Record<number, string>> = {
  30216: '64K',
  30232: '132K',
  30280: '192K',
  30250: '杜比全景声',
  30251: 'Hi-Res',
};

export function qualityLabel(qualityId: number, bandwidth?: number): string {
  const known = QUALITY_LABELS[qualityId];
  if (known) {
    return known;
  }
  if (bandwidth && bandwidth > 0) {
    return `${Math.max(1, Math.round(bandwidth / 1000))}K`;
  }
  return `音质 ${qualityId}`;
}

export function mapVideoMetadata(data: unknown, input: MediaInput): VideoMetadata {
  const record = asRecord(data);
  if (!record) {
    throw new PlayerError('VIDEO_NOT_FOUND', '视频信息格式异常。');
  }
  const bvid = readString(record, 'bvid') ?? (input.kind === 'bvid' ? input.value : '');
  const aid = readInt(record, 'aid') ?? 0;
  const title = readString(record, 'title');
  if (!title || (!bvid && aid <= 0)) {
    throw new PlayerError('VIDEO_NOT_FOUND', '视频不存在或不可见。');
  }

  const owner = asRecord(record.owner);
  const uploaderName = (owner && readString(owner, 'name')) ?? '未知UP主';
  const uploaderMid = owner ? readInt(owner, 'mid') : undefined;
  const coverUrl = normalizeHttpUrl(readString(record, 'pic'));
  const durationSeconds = readInt(record, 'duration');

  const pages: VideoPage[] = [];
  for (const rawPage of asArray(record.pages)) {
    const page = asRecord(rawPage);
    if (!page) {
      continue;
    }
    const cid = readInt(page, 'cid');
    if (!cid || cid <= 0) {
      continue;
    }
    const pageNumber = readInt(page, 'page') ?? pages.length + 1;
    const pageItem: VideoPage = {
      pageNumber,
      cid,
      title: readString(page, 'part') ?? `P${pageNumber}`,
    };
    const pageDuration = readInt(page, 'duration');
    if (pageDuration !== undefined && pageDuration > 0) {
      pageItem.durationSeconds = pageDuration;
    }
    pages.push(pageItem);
  }
  pages.sort((a, b) => a.pageNumber - b.pageNumber);

  if (pages.length === 0) {
    const cid = readInt(record, 'cid');
    if (cid && cid > 0) {
      const single: VideoPage = { pageNumber: 1, cid, title: title };
      if (durationSeconds !== undefined && durationSeconds > 0) {
        single.durationSeconds = durationSeconds;
      }
      pages.push(single);
    }
  }

  if (pages.length === 0) {
    throw new PlayerError('VIDEO_UNAVAILABLE', '没有可播放的分 P。');
  }

  const metadata: VideoMetadata = {
    providerId: 'bilibili',
    aid,
    bvid,
    title,
    uploaderName,
    durationSeconds: durationSeconds && durationSeconds > 0 ? durationSeconds : undefined,
    pages,
    canonicalUrl:
      input.canonicalUrl ??
      `https://www.bilibili.com/video/${bvid || `av${String(aid)}`}`,
  };
  if (coverUrl) {
    metadata.coverUrl = coverUrl;
  }
  if (uploaderMid !== undefined) {
    metadata.uploaderMid = uploaderMid;
  }
  return metadata;
}

export function mapAudioTracks(data: unknown): AudioTrackDescriptor[] {
  const record = asRecord(data);
  const dash = record ? asRecord(record.dash) : null;
  if (!dash) {
    throw new PlayerError('AUDIO_TRACK_NOT_FOUND', '该视频没有可用音轨。');
  }

  const tracks: AudioTrackDescriptor[] = [];
  for (const raw of asArray(dash.audio)) {
    const track = mapAudioCandidate(asRecord(raw), 'audio');
    if (track) {
      tracks.push(track);
    }
  }
  const flac = asRecord(dash.flac);
  if (flac) {
    const flacTrack = mapAudioCandidate(asRecord(flac.audio), 'flac');
    if (flacTrack) {
      tracks.push(flacTrack);
    }
  }

  if (tracks.length === 0) {
    throw new PlayerError('AUDIO_TRACK_NOT_FOUND', '该视频没有可用音轨。');
  }
  return tracks;
}

function mapAudioCandidate(
  record: Record<string, unknown> | null,
  containerHint: string,
): AudioTrackDescriptor | null {
  if (!record) {
    return null;
  }
  const sourceUrl = normalizeHttpUrl(
    readString(record, 'baseUrl') ?? readString(record, 'base_url'),
  );
  if (!sourceUrl) {
    return null;
  }
  const qualityId = readInt(record, 'id') ?? 0;
  const bandwidth = readNumber(record, 'bandwidth');
  const codec = readString(record, 'codecs') ?? 'unknown';
  const mimeType = readString(record, 'mimeType') ?? readString(record, 'mime_type');
  const container = mimeType?.includes('flac') || containerHint === 'flac' ? 'flac' : 'mp4';

  const backupUrls: string[] = [];
  for (const raw of [
    ...asArray(record.backupUrl),
    ...asArray(record.backup_url),
  ]) {
    if (typeof raw !== 'string') {
      continue;
    }
    const url = normalizeHttpUrl(raw);
    if (url) {
      backupUrls.push(url);
    }
  }

  const track: AudioTrackDescriptor = {
    id: `audio-${qualityId}-${bandwidth ?? 0}`,
    qualityId,
    qualityLabel: qualityLabel(qualityId, bandwidth),
    codec,
    container,
    sourceUrl,
    backupUrls,
    requiresTranscode: requiresTranscode(codec, container),
  };
  if (bandwidth !== undefined) {
    track.bandwidth = bandwidth;
  }
  if (mimeType) {
    track.mimeType = mimeType;
  }
  return track;
}

export function requiresTranscode(codec: string, container: string): boolean {
  const value = codec.toLowerCase();
  if (container === 'flac' || value.startsWith('flac')) {
    return false;
  }
  // VS Code webviews reliably play MP3, FLAC, Ogg and WAV. AAC/MP4, Dolby and
  // unknown codecs go through FFmpeg instead of failing with MEDIA_ERR code 4.
  if (
    value.startsWith('mp3') ||
    value.startsWith('opus') ||
    value.startsWith('vorbis') ||
    value.startsWith('pcm')
  ) {
    return false;
  }
  return true;
}

export function selectAudioTrack(
  tracks: readonly AudioTrackDescriptor[],
  preference: AudioQualityPreference,
): AudioTrackDescriptor {
  const sorted = [...tracks].sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0));
  const best = sorted[0];
  if (!best) {
    throw new PlayerError('AUDIO_TRACK_NOT_FOUND', '该视频没有可用音轨。');
  }

  switch (preference) {
    case 'hires': {
      const hires = sorted.find((track) => track.qualityId === 30251 || track.container === 'flac');
      return hires ?? best;
    }
    case 'k192':
      return sorted.find((track) => track.qualityId === 30280) ?? best;
    case 'k132':
      return sorted.find((track) => track.qualityId === 30232) ?? best;
    case 'auto':
    default:
      return best;
  }
}

export function mapSearchVideoResults(data: unknown): SearchResultItem[] {
  const record = asRecord(data);
  const results = record ? asArray(record.result) : [];
  const items: SearchResultItem[] = [];
  for (const raw of results) {
    const item = asRecord(raw);
    if (!item) {
      continue;
    }
    const bvid = readString(item, 'bvid') ?? '';
    const aid = readInt(item, 'aid') ?? readInt(item, 'id') ?? 0;
    const title = stripHtml(readString(item, 'title') ?? '');
    if (!title || (aid <= 0 && !bvid)) {
      continue;
    }
    const coverUrl = normalizeHttpUrl(readString(item, 'pic'));
    const result: SearchResultItem = {
      aid,
      bvid,
      typeId: readInt(item, 'typeid') ?? 0,
      title,
      author: readString(item, 'author') ?? '未知UP主',
      durationText: readString(item, 'duration') ?? '--:--',
      playCountText: String(readInt(item, 'play') ?? 0),
      publishTimeText: String(readInt(item, 'pubdate') ?? 0),
      tagText: readString(item, 'typename') ?? '视频',
    };
    if (coverUrl) {
      result.coverUrl = coverUrl;
    }
    items.push(result);
  }
  return items;
}

export function mapSearchUserResults(data: unknown): SearchUserItem[] {
  const record = asRecord(data);
  const results = record ? asArray(record.result) : [];
  const items: SearchUserItem[] = [];
  for (const raw of results) {
    const item = asRecord(raw);
    if (!item) {
      continue;
    }
    const mid = readInt(item, 'mid') ?? readInt(item, 'id') ?? 0;
    if (mid <= 0) {
      continue;
    }
    const avatarUrl = normalizeHttpUrl(readString(item, 'upic'));
    const user: SearchUserItem = {
      mid,
      name: readString(item, 'uname') ?? '未知用户',
      fansText: String(readInt(item, 'fans') ?? 0),
      videosText: String(readInt(item, 'videos') ?? 0),
      sign: readString(item, 'usign') ?? '',
    };
    if (avatarUrl) {
      user.avatarUrl = avatarUrl;
    }
    items.push(user);
  }
  return items;
}

export function parseDurationText(value: string): number {  const trimmed = value.trim();
  if (!trimmed || trimmed === '--:--') {
    return 0;
  }
  const segments = trimmed.split(':');
  if (segments.length === 2) {
    return (Number(segments[0]) || 0) * 60 + (Number(segments[1]) || 0);
  }
  if (segments.length === 3) {
    return (Number(segments[0]) || 0) * 3600 + (Number(segments[1]) || 0) * 60 + (Number(segments[2]) || 0);
  }
  return 0;
}

export function mapRankingResults(data: unknown): SearchResultItem[] {
  const record = asRecord(data);
  const list = record ? asArray(record.list) : [];
  const items: SearchResultItem[] = [];
  for (const raw of list) {
    const item = asRecord(raw);
    if (!item) {
      continue;
    }
    const bvid = readString(item, 'bvid') ?? '';
    const aid = readInt(item, 'aid') ?? 0;
    const title = stripHtml(readString(item, 'title') ?? '');
    if (!title || (aid <= 0 && !bvid)) {
      continue;
    }
    const owner = asRecord(item.owner);
    const stat = asRecord(item.stat);
    const coverUrl = normalizeHttpUrl(readString(item, 'pic'));
    const duration = readInt(item, 'duration');
    const result: SearchResultItem = {
      aid,
      bvid,
      typeId: readInt(item, 'tid') ?? 0,
      title,
      author: (owner ? readString(owner, 'name') : undefined) ?? '未知UP主',
      durationText: duration === undefined ? '--:--' : formatClock(duration),
      playCountText: String((stat ? readInt(stat, 'view') : undefined) ?? 0),
      publishTimeText: String(readInt(item, 'pubdate') ?? 0),
      tagText: readString(item, 'tname') ?? '音乐',
    };
    if (coverUrl) {
      result.coverUrl = coverUrl;
    }
    items.push(result);
  }
  return items;
}

export function mapFavoriteFolders(data: unknown): FavoriteFolder[] {
  const rawList = Array.isArray(data)
    ? data
    : (() => {
        const record = asRecord(data);
        return record ? asArray(record.list) : [];
      })();
  const folders: FavoriteFolder[] = [];
  for (const raw of rawList) {
    const item = asRecord(raw);
    if (!item) {
      continue;
    }
    const mediaId = readInt(item, 'id') ?? 0;
    const title = readString(item, 'title') ?? '';
    if (mediaId <= 0 || !title) {
      continue;
    }
    const folder: FavoriteFolder = {
      mediaId,
      title,
      itemCount: readInt(item, 'media_count') ?? 0,
    };
    if (readInt(item, 'attr') === 0) {
      folder.isDefault = true;
    }
    folders.push(folder);
  }
  return folders;
}

export interface FavoriteItemsResult {
  items: SearchResultItem[];
  hasMore: boolean;
}

export function mapFavoriteItems(data: unknown): FavoriteItemsResult {
  const record = asRecord(data);
  const medias = record ? asArray(record.medias) : [];
  const items: SearchResultItem[] = [];
  for (const raw of medias) {
    const item = asRecord(raw);
    if (!item) {
      continue;
    }
    const aid = readInt(item, 'id') ?? 0;
    const bvid = readString(item, 'bvid') ?? '';
    const title = stripHtml(readString(item, 'title') ?? '');
    if (!title || (aid <= 0 && !bvid)) {
      continue;
    }
    const upper = asRecord(item.upper);
    const countInfo = asRecord(item.cnt_info);
    const coverUrl = normalizeHttpUrl(readString(item, 'cover'));
    const duration = readInt(item, 'duration');
    const favoriteTime = readInt(item, 'fav_time') ?? readInt(item, 'favtime');
    const result: SearchResultItem = {
      aid,
      bvid,
      typeId: readInt(item, 'type') ?? 0,
      title,
      author: (upper ? readString(upper, 'name') : undefined) ?? '未知UP主',
      durationText: duration === undefined ? '--:--' : formatClock(duration),
      playCountText: String((countInfo ? readInt(countInfo, 'play') : undefined) ?? 0),
      publishTimeText: String(readInt(item, 'pubtime') ?? 0),
      tagText: '收藏',
    };
    if (coverUrl) {
      result.coverUrl = coverUrl;
    }
    if (favoriteTime !== undefined && favoriteTime > 0) {
      result.favoriteTime = favoriteTime;
    }
    items.push(result);
  }
  return { items, hasMore: (record && readInt(record, 'has_more') === 1) || false };
}

export function mapFavoriteResourceIds(
  data: unknown,
): Array<{ aid: number; bvid?: string }> {
  if (!Array.isArray(data)) {
    return [];
  }
  const result: Array<{ aid: number; bvid?: string }> = [];
  for (const raw of data) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      result.push({ aid: raw });
      continue;
    }
    const record = asRecord(raw);
    if (!record) {
      continue;
    }
    const aid = readInt(record, 'id') ?? readInt(record, 'aid') ?? 0;
    const bvid = readString(record, 'bvid');
    if (aid > 0 || bvid) {
      result.push({ aid, ...(bvid ? { bvid } : {}) });
    }
  }
  return result;
}

function formatClock(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}
