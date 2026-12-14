import { describe, expect, it } from 'vitest';
import {
  mapSubtitleBody,
  mapSubtitleTracks,
  toLrcTimestamp,
} from '../../src/providers/bilibili/bilibiliSubtitles';

describe('mapSubtitleTracks', () => {
  it('maps valid subtitle tracks and skips invalid URLs', () => {
    const tracks = mapSubtitleTracks({
      subtitle: {
        subtitles: [
          {
            lan: 'zh-CN',
            lan_doc: '中文',
            subtitle_url: '//aisubtitle.hdslb.com/a.json',
            id_str: '1',
          },
          { lan: 'en', lan_doc: 'English', subtitle_url: 'https://aisubtitle.hdslb.com/b.json' },
          { lan: 'bad', subtitle_url: 'javascript:alert(1)' },
          { lan: 'missing' },
        ],
      },
    });
    expect(tracks).toEqual([
      {
        id: '1',
        language: 'zh-CN',
        label: '中文',
        url: 'https://aisubtitle.hdslb.com/a.json',
      },
      {
        id: 'en-1',
        language: 'en',
        label: 'English',
        url: 'https://aisubtitle.hdslb.com/b.json',
      },
    ]);
  });

  it('tolerates missing data', () => {
    expect(mapSubtitleTracks(undefined)).toEqual([]);
    expect(mapSubtitleTracks({})).toEqual([]);
  });
});

describe('mapSubtitleBody', () => {
  it('sorts by time and drops empty entries', () => {
    const lines = mapSubtitleBody({
      body: [
        { from: 2.5, content: 'second' },
        { from: 1, content: 'first' },
        { from: 3, content: '   ' },
        { from: -1, content: 'negative' },
        { content: 'missing from' },
      ],
    });
    expect(lines).toEqual(['[00:01.00]first', '[00:02.50]second']);
  });

  it('tolerates malformed input', () => {
    expect(mapSubtitleBody(null)).toEqual([]);
    expect(mapSubtitleBody({ body: 'nope' })).toEqual([]);
  });
});

describe('toLrcTimestamp', () => {
  it('formats minutes, seconds and centiseconds', () => {
    expect(toLrcTimestamp(0)).toBe('[00:00.00]');
    expect(toLrcTimestamp(61.23)).toBe('[01:01.23]');
    expect(toLrcTimestamp(3723.456)).toBe('[62:03.45]');
    expect(toLrcTimestamp(-5)).toBe('[00:00.00]');
  });
});
