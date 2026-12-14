import { describe, expect, it } from 'vitest';
import { activeLyricIndex, parseLrc } from '../../shared/lyrics';
import { formatClock } from '../../shared/time';

describe('parseLrc', () => {
  it('parses timestamps, fractions and repeated tags', () => {
    const lines = parseLrc([
      '[00:12.50]hello',
      '[62:03.4]long',
      '[00:05][00:07]repeat',
      'no timestamp',
      '',
    ]);
    expect(lines).toEqual([
      { timeMs: 5000, text: 'repeat' },
      { timeMs: 7000, text: 'repeat' },
      { timeMs: 12500, text: 'hello' },
      { timeMs: 3_723_400, text: 'long' },
      { timeMs: -1, text: 'no timestamp' },
    ]);
  });

  it('returns an empty list for blank input', () => {
    expect(parseLrc([])).toEqual([]);
    expect(parseLrc(['  '])).toEqual([]);
  });
});

describe('activeLyricIndex', () => {
  const lines = parseLrc(['[00:01]a', '[00:05]b', '[00:10]c']);

  it('finds the last line at or before the position', () => {
    expect(activeLyricIndex(lines, 0)).toBe(-1);
    expect(activeLyricIndex(lines, 1)).toBe(0);
    expect(activeLyricIndex(lines, 6)).toBe(1);
    expect(activeLyricIndex(lines, 100)).toBe(2);
  });
});

describe('formatClock', () => {
  it('formats durations', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(3661)).toBe('1:01:01');
    expect(formatClock(undefined)).toBe('--:--');
  });
});
