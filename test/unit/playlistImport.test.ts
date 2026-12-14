import { describe, expect, it } from 'vitest';
import {
  BLACKLIST_ZONES,
  IMPORT_LIMITS,
  PRIORITY_ZONES,
  buildImportQuery,
  containsSensitiveKeys,
  matchImportTrack,
  parseImportedJson,
  parseM3u,
  parsePlaylistContent,
  parseTxt,
  type ImportCandidate,
} from '../../src/application/playlistImport';
import { PlayerError } from '../../src/domain/errors';

function candidate(overrides: Partial<ImportCandidate> = {}): ImportCandidate {
  return {
    aid: 1,
    bvid: 'BV1',
    title: 'Song',
    author: 'UP',
    typeId: 193,
    durationText: '04:00',
    ...overrides,
  };
}

describe('JSON import', () => {
  it('accepts arrays of strings and objects', () => {
    expect(parseImportedJson(['A', { title: 'B', artist: 'X', duration: 240 }])).toEqual([
      { title: 'A' },
      { title: 'B', artist: 'X', durationMs: 240_000 },
    ]);
  });

  it('accepts a tracks wrapper', () => {
    expect(parseImportedJson({ tracks: [{ name: 'A', singer: 'X' }] })).toEqual([
      { title: 'A', artist: 'X' },
    ]);
  });

  it('rejects sensitive keys anywhere in the payload', () => {
    expect(containsSensitiveKeys({ nested: [{ cookie: 'x' }] })).toBe(true);
    expect(() => parseImportedJson([{ title: 'A', url: 'https://x' }])).toThrow(PlayerError);
  });

  it('rejects unknown shapes', () => {
    expect(() => parseImportedJson(42)).toThrow(PlayerError);
  });

  it('caps the number of tracks and text length', () => {
    const tracks = parseImportedJson(
      Array.from({ length: IMPORT_LIMITS.maxTracks + 20 }, (_, index) => `t${index}`),
    );
    expect(tracks).toHaveLength(IMPORT_LIMITS.maxTracks);
    expect(parseImportedJson(['x'.repeat(1000)])[0]?.title.length).toBe(
      IMPORT_LIMITS.maxTextLength,
    );
  });
});

describe('M3U and TXT import', () => {
  it('parses M3U metadata', () => {
    const tracks = parseM3u(
      '#EXTM3U\n#EXTINF:245,周杰伦 - 稻香\nhttps://example.com/a.mp3\n#EXTINF:-1,未知歌曲\n/b.mp3',
    );
    expect(tracks).toEqual([
      { title: '稻香', artist: '周杰伦', durationMs: 245_000 },
      { title: '未知歌曲' },
    ]);
  });

  it('parses TXT lines with an index prefix', () => {
    const tracks = parseTxt('1. 稻香 - 周杰伦\n\n# comment\n晴天');
    expect(tracks).toEqual([
      { title: '稻香', artist: '周杰伦' },
      { title: '晴天' },
    ]);
  });

  it('detects the format from the file name or content', () => {
    expect(parsePlaylistContent('[{"title":"A"}]', 'list.json')).toHaveLength(1);
    expect(parsePlaylistContent('#EXTM3U\n#EXTINF:1,A\nx', 'list.m3u')).toHaveLength(1);
    expect(parsePlaylistContent('A - B')).toEqual([{ title: 'A', artist: 'B' }]);
  });

  it('rejects oversized content', () => {
    expect(() => parsePlaylistContent('a'.repeat(IMPORT_LIMITS.maxBytes + 1))).toThrow(
      PlayerError,
    );
  });

  it('rejects malformed JSON', () => {
    expect(() => parsePlaylistContent('{not json', 'list.json')).toThrow(PlayerError);
  });
});

describe('matchImportTrack', () => {
  it('builds a title-artist query', () => {
    expect(buildImportQuery({ title: '稻香', artist: '周杰伦' })).toBe('稻香-周杰伦');
    expect(buildImportQuery({ title: '稻香' })).toBe('稻香');
  });

  it('skips blacklisted zones', () => {
    const zone = [...BLACKLIST_ZONES][0] ?? 26;
    expect(matchImportTrack({ title: 'Song', durationMs: 240_000 }, [candidate({ typeId: zone })])).toBeNull();
  });

  it('rejects duration mismatches beyond 20 seconds', () => {
    expect(
      matchImportTrack({ title: 'Song', durationMs: 240_000 }, [candidate({ durationText: '05:00' })]),
    ).toBeNull();
  });

  it('accepts a duration within the tolerance', () => {
    expect(
      matchImportTrack({ title: 'Song', durationMs: 240_000 }, [candidate({ durationText: '04:10' })])
        ?.candidate.aid,
    ).toBe(1);
  });

  it('prefers priority zones', () => {
    const priority = [...PRIORITY_ZONES][0] ?? 193;
    const match = matchImportTrack({ title: 'Song', durationMs: 240_000 }, [
      candidate({ aid: 1, typeId: 999 }),
      candidate({ aid: 2, typeId: priority }),
    ]);
    expect(match?.candidate.aid).toBe(2);
  });

  it('still matches when durations are unknown', () => {
    expect(
      matchImportTrack({ title: 'Song' }, [candidate({ durationText: '--:--' })])?.candidate.aid,
    ).toBe(1);
  });

  it('returns null with no candidates', () => {
    expect(matchImportTrack({ title: 'Song' }, [])).toBeNull();
  });
});
