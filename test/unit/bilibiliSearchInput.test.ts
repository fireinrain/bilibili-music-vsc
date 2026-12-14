import { describe, expect, it } from 'vitest';
import { classifySearchInput } from '../../src/providers/bilibili/bilibiliSearchInput';

describe('classifySearchInput', () => {
  it('recognizes BV and AV ids', () => {
    expect(classifySearchInput('BV1xx411c7mD')).toEqual({
      kind: 'media',
      media: { kind: 'bvid', value: 'BV1xx411c7mD' },
    });
    expect(classifySearchInput('av170001')).toEqual({
      kind: 'media',
      media: { kind: 'avid', value: '170001' },
    });
  });

  it('recognizes video URLs and short links', () => {
    expect(classifySearchInput('https://www.bilibili.com/video/BV1xx411c7mD?p=2').kind).toBe(
      'media',
    );
    expect(classifySearchInput('https://b23.tv/abc123').kind).toBe('media');
    expect(classifySearchInput('b23.tv/abc123').kind).toBe('media');
    expect(classifySearchInput('m.bilibili.com/video/av170001').kind).toBe('media');
  });

  it('treats keywords and unsafe URLs as keyword searches', () => {
    expect(classifySearchInput('周杰伦 稻香')).toEqual({ kind: 'keyword' });
    expect(classifySearchInput('')).toEqual({ kind: 'keyword' });
    expect(classifySearchInput('https://evil.com/video/BV1xx411c7mD')).toEqual({
      kind: 'keyword',
    });
    expect(classifySearchInput('javascript:alert(1)')).toEqual({ kind: 'keyword' });
  });
});
