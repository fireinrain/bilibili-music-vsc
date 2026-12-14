import { describe, expect, it } from 'vitest';
import { parseByteRange } from '../../src/playback/rangeRequest';

describe('parseByteRange', () => {
  it('returns null without a header', () => {
    expect(parseByteRange(undefined, 100)).toBeNull();
    expect(parseByteRange('bytes=0-1', 0)).toBeNull();
  });

  it('parses explicit, open-ended and suffix ranges', () => {
    expect(parseByteRange('bytes=0-99', 100)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange('bytes=50-', 100)).toEqual({ start: 50, end: 99 });
    expect(parseByteRange('bytes=-20', 100)).toEqual({ start: 80, end: 99 });
    expect(parseByteRange('bytes=10-500', 100)).toEqual({ start: 10, end: 99 });
  });

  it('rejects unsatisfiable or malformed ranges', () => {
    for (const header of [
      'bytes=100-',
      'bytes=10-5',
      'bytes=-0',
      'bytes=',
      'items=0-1',
      'bytes=0-1,2-3',
    ]) {
      expect(parseByteRange(header, 100), header).toBe('invalid');
    }
  });
});
