import { describe, expect, it } from 'vitest';
import {
  LyricsService,
  pickSubtitleTrack,
  toLyricsView,
  type LyricsSource,
} from '../../src/application/lyricsService';
import type { SubtitleTrack } from '../../src/domain/models';
import { makeItem } from '../fixtures/factories';

function track(language: string, label = language): SubtitleTrack {
  return {
    id: language,
    language,
    label,
    url: `https://aisubtitle.hdslb.com/${language}.json`,
  };
}

class FakeSource implements LyricsSource {
  tracks: SubtitleTrack[] = [track('en'), track('zh-CN')];
  lines: string[] = ['[00:01.00]hello'];
  subtitleCalls = 0;
  lineCalls = 0;

  resolveSubtitles(): Promise<SubtitleTrack[]> {
    this.subtitleCalls += 1;
    return Promise.resolve(this.tracks);
  }

  fetchLines(): Promise<string[]> {
    this.lineCalls += 1;
    return Promise.resolve(this.lines);
  }
}

describe('pickSubtitleTrack', () => {
  it('prefers Chinese tracks, then the first track', () => {
    expect(pickSubtitleTrack([track('en'), track('zh-CN')])?.language).toBe('zh-CN');
    expect(pickSubtitleTrack([track('en'), track('ja')])?.language).toBe('en');
    expect(pickSubtitleTrack([])).toBeNull();
  });
});

describe('LyricsService', () => {
  it('loads, caches and exposes lyrics', async () => {
    const source = new FakeSource();
    const service = new LyricsService({ source });
    const item = makeItem({ id: 't1' });
    const controller = new AbortController();

    const record = await service.load(item, controller.signal);
    expect(record).toEqual({ trackId: 't1', lines: ['[00:01.00]hello'], offsetMs: 0 });
    expect(source.subtitleCalls).toBe(1);

    await service.load(item, controller.signal);
    expect(source.subtitleCalls).toBe(1);
    expect(source.lineCalls).toBe(1);
  });

  it('returns null without tracks or lines', async () => {
    const source = new FakeSource();
    const service = new LyricsService({ source });
    const controller = new AbortController();

    source.tracks = [];
    expect(await service.load(makeItem({ id: 'a' }), controller.signal)).toBeNull();

    source.tracks = [track('zh-CN')];
    source.lines = [];
    expect(await service.load(makeItem({ id: 'b' }), controller.signal)).toBeNull();
  });

  it('clamps offsets and persists them in the cache', async () => {
    const source = new FakeSource();
    const service = new LyricsService({ source });
    await service.load(makeItem({ id: 't1' }), new AbortController().signal);

    expect(service.setOffset('t1', 99_999)?.offsetMs).toBe(30_000);
    expect(service.setOffset('t1', -99_999)?.offsetMs).toBe(-30_000);
    expect(service.get('t1')?.offsetMs).toBe(-30_000);
    expect(service.setOffset('missing', 100)).toBeNull();
  });

  it('evicts the least recently used entry', async () => {
    const source = new FakeSource();
    const service = new LyricsService({ source, maxEntries: 2 });
    const signal = new AbortController().signal;
    await service.load(makeItem({ id: 'a' }), signal);
    await service.load(makeItem({ id: 'b' }), signal);
    service.get('a');
    await service.load(makeItem({ id: 'c' }), signal);

    expect(service.get('b')).toBeNull();
    expect(service.get('a')).not.toBeNull();
    expect(service.get('c')).not.toBeNull();
  });

  it('rejects an already aborted load', async () => {
    const service = new LyricsService({ source: new FakeSource() });
    const controller = new AbortController();
    controller.abort();
    await expect(service.load(makeItem({ id: 't1' }), controller.signal)).rejects.toMatchObject({
      code: 'PLAYBACK_ABORTED',
    });
  });

  it('copies lines into the view', () => {
    const record = { trackId: 't1', lines: ['a'], offsetMs: 500 };
    const view = toLyricsView(record);
    expect(view).toEqual({ trackId: 't1', lines: ['a'], offsetMs: 500 });
    view.lines.push('b');
    expect(record.lines).toEqual(['a']);
  });
});
