import { PlayerError } from '../domain/errors';
import { parseClockDuration } from '../domain/format';

export interface ImportedTrack {
  title: string;
  artist?: string;
  durationMs?: number;
  sourceId?: string;
}

/** The subset of a Bilibili search result needed for matching. */
export interface ImportCandidate {
  aid: number;
  bvid: string;
  title: string;
  author: string;
  typeId: number;
  durationText: string;
  coverUrl?: string;
}

export interface ImportMatch {
  candidate: ImportCandidate;
  score: number;
}

export const IMPORT_LIMITS = {
  maxBytes: 1_000_000,
  maxTracks: 500,
  maxTextLength: 300,
} as const;

/** Zones that rarely contain the original song. */
export const BLACKLIST_ZONES: ReadonlySet<number> = new Set([26, 29, 31, 201, 238]);
/** Zones that usually contain the original music/MV. */
export const PRIORITY_ZONES: ReadonlySet<number> = new Set([193, 130, 267]);
export const MAX_DURATION_DIFF_MS = 20_000;

const SENSITIVE_KEYS = new Set([
  'cookie',
  'sessdata',
  'bili_jct',
  'dedeuserid',
  'url',
  'sourceurl',
  'token',
  'authorization',
  'refreshtoken',
  'refresh_token',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rejects imported payloads that carry credentials or playback URLs. */
export function containsSensitiveKeys(value: unknown, depth = 0): boolean {
  if (depth > 12) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.some((entry) => containsSensitiveKeys(entry, depth + 1));
  }
  if (isRecord(value)) {
    for (const [key, entry] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        return true;
      }
      if (containsSensitiveKeys(entry, depth + 1)) {
        return true;
      }
    }
  }
  return false;
}

function cleanText(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, IMPORT_LIMITS.maxTextLength);
}

function readDurationMs(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // Explicit milliseconds are large; small numbers are treated as seconds.
    return value >= 10_000 ? Math.round(value) : Math.round(value * 1000);
  }
  if (typeof value === 'string') {
    const seconds = parseClockDuration(value);
    return seconds === null ? undefined : seconds * 1000;
  }
  return undefined;
}

function toImportedTrack(value: unknown): ImportedTrack | null {
  if (typeof value === 'string') {
    const title = cleanText(value);
    return title ? { title } : null;
  }
  if (!isRecord(value)) {
    return null;
  }
  const title = cleanText(value.title ?? value.name ?? value.song);
  const artist = cleanText(value.artist ?? value.singer ?? value.author);
  if (!title && !artist) {
    return null;
  }
  const track: ImportedTrack = { title: title || artist };
  if (artist && title) {
    track.artist = artist;
  }
  const durationMs = readDurationMs(value.durationMs ?? value.duration);
  if (durationMs !== undefined) {
    track.durationMs = durationMs;
  }
  const sourceId = cleanText(value.id ?? value.sourceId);
  if (sourceId) {
    track.sourceId = sourceId;
  }
  return track;
}

export function parseImportedJson(value: unknown): ImportedTrack[] {
  if (containsSensitiveKeys(value)) {
    throw new PlayerError('INVALID_INPUT', '导入数据包含敏感字段，已拒绝。');
  }
  const list = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.tracks)
      ? value.tracks
      : null;
  if (!list) {
    throw new PlayerError('INVALID_INPUT', '无法识别的歌单格式。');
  }
  const tracks: ImportedTrack[] = [];
  for (const entry of list) {
    if (tracks.length >= IMPORT_LIMITS.maxTracks) {
      break;
    }
    const track = toImportedTrack(entry);
    if (track) {
      tracks.push(track);
    }
  }
  return tracks;
}

function splitArtistTitle(value: string): { title: string; artist?: string } {
  const separator = value.indexOf(' - ');
  if (separator < 0) {
    return { title: cleanText(value) };
  }
  const artist = cleanText(value.slice(0, separator));
  const title = cleanText(value.slice(separator + 3));
  return artist && title ? { title, artist } : { title: cleanText(value) };
}

export function parseM3u(text: string): ImportedTrack[] {
  const tracks: ImportedTrack[] = [];
  let pending: ImportedTrack | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const rest = line.slice('#EXTINF:'.length);
      const comma = rest.indexOf(',');
      const durationText = comma >= 0 ? rest.slice(0, comma) : '';
      const display = comma >= 0 ? rest.slice(comma + 1) : rest;
      const seconds = Number.parseFloat(durationText);
      const parsed = splitArtistTitle(display);
      pending = { ...parsed };
      if (Number.isFinite(seconds) && seconds > 0) {
        pending.durationMs = Math.round(seconds * 1000);
      }
      continue;
    }
    if (line.startsWith('#')) {
      continue;
    }
    if (pending) {
      tracks.push(pending);
      pending = null;
      if (tracks.length >= IMPORT_LIMITS.maxTracks) {
        break;
      }
    }
  }
  if (pending && tracks.length < IMPORT_LIMITS.maxTracks) {
    tracks.push(pending);
  }
  return tracks;
}

export function parseTxt(text: string): ImportedTrack[] {
  const tracks: ImportedTrack[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    if (tracks.length >= IMPORT_LIMITS.maxTracks) {
      break;
    }
    const line = rawLine.trim().replace(/^\d+[.)、]\s*/, '');
    if (!line || line.startsWith('#')) {
      continue;
    }
    const separator = line.indexOf(' - ');
    if (separator < 0) {
      tracks.push({ title: cleanText(line) });
      continue;
    }
    const title = cleanText(line.slice(0, separator));
    const artist = cleanText(line.slice(separator + 3));
    tracks.push(artist ? { title, artist } : { title });
  }
  return tracks;
}

export function parsePlaylistContent(text: string, fileName?: string): ImportedTrack[] {
  if (Buffer.byteLength(text, 'utf8') > IMPORT_LIMITS.maxBytes) {
    throw new PlayerError('INVALID_INPUT', '歌单文件过大。');
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }
  const lowerName = (fileName ?? '').toLowerCase();
  if (lowerName.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new PlayerError('INVALID_INPUT', 'JSON 歌单格式错误。');
    }
    return parseImportedJson(parsed);
  }
  if (lowerName.endsWith('.m3u') || lowerName.endsWith('.m3u8') || trimmed.startsWith('#EXTM3U')) {
    return parseM3u(text);
  }
  return parseTxt(text);
}

export function buildImportQuery(track: ImportedTrack): string {
  const title = track.title.trim();
  const artist = track.artist?.trim() ?? '';
  if (!artist) {
    return title;
  }
  if (!title) {
    return artist;
  }
  return `${title}-${artist}`;
}

function candidateDurationMs(candidate: ImportCandidate): number | null {
  const seconds = parseClockDuration(candidate.durationText);
  return seconds === null ? null : seconds * 1000;
}

/**
 * Mirrors the upstream matching rules: skip blacklisted zones, require a
 * duration within 20s when both sides are known, and prefer music zones.
 */
export function matchImportTrack(
  track: ImportedTrack,
  candidates: readonly ImportCandidate[],
): ImportMatch | null {
  let best: ImportMatch | null = null;
  for (const candidate of candidates) {
    if (BLACKLIST_ZONES.has(candidate.typeId)) {
      continue;
    }
    const candidateMs = candidateDurationMs(candidate);
    let durationDiff = MAX_DURATION_DIFF_MS;
    if (track.durationMs && candidateMs !== null) {
      durationDiff = Math.abs(candidateMs - track.durationMs);
      if (durationDiff > MAX_DURATION_DIFF_MS) {
        continue;
      }
    }
    const score = (PRIORITY_ZONES.has(candidate.typeId) ? 0 : 100_000) + durationDiff;
    if (!best || score < best.score) {
      best = { candidate, score };
    }
  }
  return best;
}
