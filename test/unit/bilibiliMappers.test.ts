import { describe, expect, it } from 'vitest';
import {
  mapAudioTracks,
  mapSearchUserResults,
  mapSearchVideoResults,
  mapVideoMetadata,
  mapFavoriteResourceIds,
  mapFavoriteItems,
  parseDurationText,
  requiresTranscode,
  selectAudioTrack,
} from '../../src/providers/bilibili/bilibiliMappers';
import { PlayerError } from '../../src/domain/errors';

const viewFixture = {
  bvid: 'BV1xx411c7mD',
  aid: 170001,
  title: '测试视频',
  pic: '//i0.hdslb.com/bfs/archive/cover.jpg',
  owner: { mid: 42, name: 'UP 主' },
  duration: 245,
  pages: [
    { cid: 222, page: 2, part: 'P2', duration: 100 },
    { cid: 111, page: 1, part: 'P1', duration: 145 },
    { cid: 0, page: 3, part: 'invalid' },
  ],
};

const playurlFixture = {
  dash: {
    audio: [
      {
        id: 30216,
        baseUrl: 'https://upos.example.bilivideo.com/low.m4s',
        backupUrl: ['https://backup.example.bilivideo.com/low.m4s'],
        bandwidth: 64_000,
        codecs: 'mp4a.40.2',
        mimeType: 'audio/mp4',
      },
      {
        id: 30280,
        base_url: 'https://upos.example.bilivideo.com/high.m4s',
        bandwidth: 192_000,
        codecs: 'mp4a.40.2',
        mime_type: 'audio/mp4',
      },
      {
        id: 30250,
        baseUrl: 'https://upos.example.bilivideo.com/dolby.m4s',
        bandwidth: 448_000,
        codecs: 'ec-3',
        mimeType: 'audio/mp4',
      },
    ],
    flac: {
      audio: {
        id: 30251,
        baseUrl: 'https://upos.example.bilivideo.com/hires.flac',
        bandwidth: 1_411_000,
        codecs: 'flac',
        mimeType: 'audio/flac',
      },
    },
  },
};

describe('mapVideoMetadata', () => {
  it('maps fields and sorts pages', () => {
    const metadata = mapVideoMetadata(viewFixture, { kind: 'bvid', value: 'BV1xx411c7mD' });
    expect(metadata.title).toBe('测试视频');
    expect(metadata.aid).toBe(170001);
    expect(metadata.uploaderName).toBe('UP 主');
    expect(metadata.uploaderMid).toBe(42);
    expect(metadata.coverUrl).toBe('https://i0.hdslb.com/bfs/archive/cover.jpg');
    expect(metadata.pages.map((page) => page.cid)).toEqual([111, 222]);
    expect(metadata.pages.map((page) => page.pageNumber)).toEqual([1, 2]);
  });

  it('upgrades Bilibili image URLs to HTTPS', () => {
    const metadata = mapVideoMetadata(
      {
        bvid: 'BV1xx411c7mD',
        aid: 1,
        title: 'Title',
        cid: 9,
        pic: 'http://i0.hdslb.com/bfs/archive/cover.jpg',
      },
      { kind: 'bvid', value: 'BV1xx411c7mD' },
    );
    expect(metadata.coverUrl).toBe('https://i0.hdslb.com/bfs/archive/cover.jpg');
  });

  it('falls back to the video cid when pages are missing', () => {
    const metadata = mapVideoMetadata(
      { bvid: 'BV1xx411c7mD', aid: 1, title: 'Single', cid: 999, duration: 30 },
      { kind: 'bvid', value: 'BV1xx411c7mD' },
    );
    expect(metadata.pages).toHaveLength(1);
    expect(metadata.pages[0]?.cid).toBe(999);
  });

  it('rejects missing titles and empty pages', () => {
    expect(() => mapVideoMetadata({ aid: 1, pages: [] }, { kind: 'avid', value: '1' })).toThrow(
      PlayerError,
    );
    expect(() =>
      mapVideoMetadata({ bvid: 'BV1xx411c7mD', aid: 1, title: 'No pages' }, { kind: 'bvid', value: 'BV1xx411c7mD' }),
    ).toThrow(/分 P/);
  });
});

describe('mapAudioTracks and selectAudioTrack', () => {
  it('maps audio and flac candidates', () => {
    const tracks = mapAudioTracks(playurlFixture);
    expect(tracks).toHaveLength(4);
    const flac = tracks.find((track) => track.container === 'flac');
    expect(flac?.qualityLabel).toBe('Hi-Res');
    expect(flac?.requiresTranscode).toBe(false);
    const dolby = tracks.find((track) => track.qualityId === 30250);
    expect(dolby?.requiresTranscode).toBe(true);
    expect(tracks.find((track) => track.qualityId === 30216)?.backupUrls).toHaveLength(1);
  });

  it('marks only reliably supported codecs as native', () => {
    expect(requiresTranscode('flac', 'flac')).toBe(false);
    expect(requiresTranscode('opus', 'ogg')).toBe(false);
    expect(requiresTranscode('vorbis', 'ogg')).toBe(false);
    expect(requiresTranscode('mp3', 'mp3')).toBe(false);
    expect(requiresTranscode('mp4a.40.2', 'mp4')).toBe(true);
    expect(requiresTranscode('ec-3', 'mp4')).toBe(true);
    expect(requiresTranscode('unknown', 'mp4')).toBe(true);
  });

  it('rejects payloads without audio', () => {
    expect(() => mapAudioTracks({ dash: { audio: [] } })).toThrow(PlayerError);
    expect(() => mapAudioTracks({})).toThrow(PlayerError);
  });

  it('selects by preference with fallback', () => {
    const tracks = mapAudioTracks(playurlFixture);
    expect(selectAudioTrack(tracks, 'auto').qualityId).toBe(30251);
    expect(selectAudioTrack(tracks, 'hires').qualityId).toBe(30251);
    expect(selectAudioTrack(tracks, 'k192').qualityId).toBe(30280);
    // No 132K stream: fall back to the highest available bitrate.
    expect(selectAudioTrack(tracks, 'k132').qualityId).toBe(30251);

    const withoutHires = tracks.filter((track) => track.container !== 'flac');
    expect(selectAudioTrack(withoutHires, 'hires').qualityId).toBe(30250);
  });
});

describe('search mappers', () => {  it('strips keyword markup and normalizes cover URLs', () => {
    const items = mapSearchVideoResults({
      result: [
        {
          aid: 1,
          bvid: 'BV1',
          typeid: 193,
          title: '<em class="keyword">周杰伦</em> - 稻香',
          author: 'UP',
          pic: '//i0.hdslb.com/cover.jpg',
          duration: '04:00',
          play: 123,
          pubdate: 1700000000,
          typename: 'MV',
        },
      ],
    });
    expect(items[0]?.title).toBe('周杰伦 - 稻香');
    expect(items[0]?.coverUrl).toBe('https://i0.hdslb.com/cover.jpg');
  });

  it('maps users and drops invalid ids', () => {
    const users = mapSearchUserResults({
      result: [
        { mid: 7, uname: 'Alice', fans: 10, videos: 2, usign: 'hi' },
        { mid: 0, uname: 'invalid' },
      ],
    });
    expect(users).toHaveLength(1);
    expect(users[0]?.name).toBe('Alice');
  });

  it('parses duration text', () => {
    expect(parseDurationText('04:05')).toBe(245);
    expect(parseDurationText('1:02:03')).toBe(3723);
    expect(parseDurationText('--:--')).toBe(0);
  });

  it('keeps the Bilibili favorite time', () => {
    const mapped = mapFavoriteItems({
      medias: [
        { id: 1, bvid: 'BV1', title: 'T', duration: 60, fav_time: 1_700_000_000 },
        { id: 2, bvid: 'BV2', title: 'T2', duration: 60 },
      ],
    });
    expect(mapped.items[0]?.favoriteTime).toBe(1_700_000_000);
    expect(mapped.items[1]?.favoriteTime).toBeUndefined();
  });

  it('maps favorite resource ids', () => {    expect(
      mapFavoriteResourceIds([
        170001,
        { id: 170002, bvid: 'BV2' },
        { bvid: 'BV3' },
        { id: 0 },
        'x',
      ]),
    ).toEqual([{ aid: 170001 }, { aid: 170002, bvid: 'BV2' }, { aid: 0, bvid: 'BV3' }]);
    expect(mapFavoriteResourceIds(null)).toEqual([]);
    expect(mapFavoriteResourceIds({})).toEqual([]);
  });
});
