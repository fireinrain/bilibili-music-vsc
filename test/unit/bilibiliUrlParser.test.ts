import { describe, expect, it } from 'vitest';
import { parseBilibiliInput } from '../../src/providers/bilibili/bilibiliUrlParser';
import { PlayerError } from '../../src/domain/errors';

describe('parseBilibiliInput', () => {
  it('accepts a bare BV id', () => {
    expect(parseBilibiliInput('BV1xx411c7mD')).toEqual({ kind: 'bvid', value: 'BV1xx411c7mD' });
  });

  it('accepts a bare av id', () => {
    expect(parseBilibiliInput('av170001')).toEqual({ kind: 'avid', value: '170001' });
  });

  it('accepts a standard video URL and keeps the page', () => {
    expect(parseBilibiliInput('https://www.bilibili.com/video/BV1xx411c7mD?p=2')).toEqual({
      kind: 'bvid',
      value: 'BV1xx411c7mD',
      page: 2,
      canonicalUrl: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2',
    });
  });

  it('accepts m.bilibili.com and av URLs', () => {
    expect(parseBilibiliInput('https://m.bilibili.com/video/av170001').kind).toBe('avid');
  });

  it('accepts b23.tv short links for later expansion', () => {
    const parsed = parseBilibiliInput('https://b23.tv/abc123');
    expect(parsed.kind).toBe('url');
    expect(parsed.value).toBe('https://b23.tv/abc123');
  });

  it('rejects empty input', () => {
    expect(() => parseBilibiliInput('   ')).toThrow(PlayerError);
  });

  it('rejects non-https URLs', () => {
    expect(() => parseBilibiliInput('http://www.bilibili.com/video/BV1xx411c7mD')).toThrow(
      /HTTPS/,
    );
  });

  it('rejects foreign hosts and schemes', () => {
    for (const input of [
      'https://evil.com/video/BV1xx411c7mD',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'https://localhost/video/BV1xx411c7mD',
      'https://www.bilibili.com.evil.com/video/BV1xx411c7mD',
      'https://www.bilibili.com@evil.com/video/BV1xx411c7mD',
    ]) {
      expect(() => parseBilibiliInput(input)).toThrow(PlayerError);
    }
  });

  it('rejects non-video bilibili paths', () => {
    expect(() => parseBilibiliInput('https://www.bilibili.com/account/history')).toThrow(
      PlayerError,
    );
  });

  it('rejects malformed ids', () => {
    expect(() => parseBilibiliInput('BV123')).toThrow(PlayerError);
    expect(() => parseBilibiliInput('av')).toThrow(PlayerError);
  });
});
