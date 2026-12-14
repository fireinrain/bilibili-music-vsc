import { describe, expect, it } from 'vitest';
import {
  BilibiliAudioSourceResolver,
  type AudioSourceResolver,
} from '../../src/application/audioSourceResolver';
import type { AudioQualityPreference, VideoMetadata } from '../../src/domain/models';
import type { MediaProvider } from '../../src/providers/mediaProvider';
import { makeItem } from '../fixtures/factories';

const video: VideoMetadata = {
  providerId: 'fake',
  aid: 1,
  bvid: 'BV1',
  title: 'Video',
  uploaderName: 'UP',
  pages: [
    { pageNumber: 1, cid: 11, title: 'P1', durationSeconds: 100 },
    { pageNumber: 2, cid: 22, title: 'P2' },
  ],
  canonicalUrl: 'https://www.bilibili.com/video/BV1',
};

function provider(options: { tracks?: boolean; pages?: boolean; transcode?: boolean } = {}): MediaProvider {
  return {
    id: 'fake',
    resolveVideo: () =>
      Promise.resolve(
        options.pages === false ? { ...video, pages: [] } : video,
      ),
    resolveAudioTracks: (_video, page, preference) => {
      if (options.tracks === false) {
        return Promise.resolve([]);
      }
      expect(preference).toBeTypeOf('string');
      expect([11, 22]).toContain(page.cid);
      return Promise.resolve([
        {
          id: 'track',
          qualityId: 30280,
          qualityLabel: '192K',
          codec: 'mp4a.40.2',
          container: 'mp4',
          sourceUrl: 'https://cdn.example/a.m4s',
          backupUrls: ['https://cdn.example/b.m4s'],
          requiresTranscode: options.transcode === true,
        },
      ]);
    },
  };
}

describe('BilibiliAudioSourceResolver', () => {
  const resolve = (resolver: AudioSourceResolver, preference: AudioQualityPreference = 'k192') =>
    resolver.resolve(makeItem({ id: 'item', page: 2, bvid: 'BV1' }), preference, new AbortController().signal);

  it('resolves the requested page and returns the selected track', async () => {
    const result = await resolve(new BilibiliAudioSourceResolver(provider()));
    expect(result).toMatchObject({
      trackId: 'item',
      sourceUrl: 'https://cdn.example/a.m4s',
      backupUrls: ['https://cdn.example/b.m4s'],
      requiresTranscode: false,
      seekable: true,
    });
  });

  it('marks transcoded sources as not seekable', async () => {
    const result = await resolve(new BilibiliAudioSourceResolver(provider({ transcode: true })));
    expect(result.requiresTranscode).toBe(true);
    expect(result.seekable).toBe(false);
  });

  it('keeps the page duration when available', async () => {
    const resolver = new BilibiliAudioSourceResolver(provider());
    const result = await resolver.resolve(
      makeItem({ id: 'item', page: 1, bvid: 'BV1' }),
      'k192',
      new AbortController().signal,
    );
    expect(result.durationSeconds).toBe(100);
  });

  it('falls back to the first page when the requested page is missing', async () => {
    const result = await resolve(
      new BilibiliAudioSourceResolver(provider()),
      'auto',
    );
    expect(result.trackId).toBe('item');
  });

  it('fails when no audio track is available', async () => {
    await expect(resolve(new BilibiliAudioSourceResolver(provider({ tracks: false })))).rejects.toMatchObject({
      code: 'AUDIO_TRACK_NOT_FOUND',
    });
  });

  it('fails when the video has no pages', async () => {
    await expect(resolve(new BilibiliAudioSourceResolver(provider({ pages: false })))).rejects.toMatchObject({
      code: 'VIDEO_UNAVAILABLE',
    });
  });
});
