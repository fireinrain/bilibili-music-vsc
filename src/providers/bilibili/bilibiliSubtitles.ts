import type { SubtitleTrack } from '../../domain/models';
import { asArray, asRecord, normalizeHttpUrl, readNumber, readString } from './bilibiliSchemas';

const MAX_LYRIC_LINES = 2000;

/** Maps `data.subtitle.subtitles` from `/x/player/wbi/v2`. */
export function mapSubtitleTracks(data: unknown): SubtitleTrack[] {
  const record = asRecord(data);
  const subtitle = record ? asRecord(record.subtitle) : null;
  const tracks: SubtitleTrack[] = [];
  for (const raw of subtitle ? asArray(subtitle.subtitles) : []) {
    const item = asRecord(raw);
    if (!item) {
      continue;
    }
    const url = normalizeHttpUrl(readString(item, 'subtitle_url'));
    if (!url) {
      continue;
    }
    const language = readString(item, 'lan') ?? 'unknown';
    tracks.push({
      id: readString(item, 'id_str') ?? readString(item, 'id') ?? `${language}-${tracks.length}`,
      language,
      label: readString(item, 'lan_doc') ?? language,
      url,
    });
  }
  return tracks;
}

/** Converts `{ body: [{ from, content }] }` into timestamped LRC lines. */
export function mapSubtitleBody(value: unknown): string[] {
  const record = asRecord(value);
  const body = record ? asArray(record.body) : [];
  const entries: Array<{ from: number; content: string }> = [];
  for (const raw of body) {
    const item = asRecord(raw);
    if (!item) {
      continue;
    }
    const from = readNumber(item, 'from');
    const content = readString(item, 'content');
    if (from === undefined || from < 0 || !content) {
      continue;
    }
    entries.push({ from, content: content.trim() });
  }
  entries.sort((a, b) => a.from - b.from);
  return entries
    .slice(0, MAX_LYRIC_LINES)
    .map((entry) => `${toLrcTimestamp(entry.from)}${entry.content}`);
}

export function toLrcTimestamp(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const minutes = Math.floor(totalMs / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const centis = Math.floor((totalMs % 1000) / 10);
  return `[${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
}
