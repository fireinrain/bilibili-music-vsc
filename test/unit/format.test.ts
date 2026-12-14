import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatCount,
  formatDuration,
  parseClockDuration,
  truncateText,
} from '../../src/domain/format';

describe('formatDuration', () => {
  it('formats unknown or invalid values', () => {
    expect(formatDuration(undefined)).toBe('--:--');
    expect(formatDuration(null)).toBe('--:--');
    expect(formatDuration(-1)).toBe('--:--');
    expect(formatDuration(Number.NaN)).toBe('--:--');
  });

  it('formats minutes and hours', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(90)).toBe('1:30');
    expect(formatDuration(3661)).toBe('1:01:01');
  });
});

describe('formatCount', () => {
  it('formats small and large counts', () => {
    expect(formatCount(999)).toBe('999');
    expect(formatCount(12_345)).toBe('1.2万');
    expect(formatCount(100_000_000)).toBe('1亿');
  });

  it('guards invalid values', () => {
    expect(formatCount(-5)).toBe('0');
    expect(formatCount(Number.NaN)).toBe('0');
  });
});

describe('formatBytes', () => {
  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024 * 2)).toBe('2 MB');
  });
});

describe('parseClockDuration', () => {
  it('parses clock strings', () => {
    expect(parseClockDuration('04:05')).toBe(245);
    expect(parseClockDuration('1:02:03')).toBe(3723);
  });

  it('rejects unknown and malformed values', () => {
    expect(parseClockDuration(undefined)).toBeNull();
    expect(parseClockDuration('--:--')).toBeNull();
    expect(parseClockDuration('abc')).toBeNull();
    expect(parseClockDuration('1:2:3:4')).toBeNull();
  });
});

describe('truncateText', () => {
  it('shortens with an ellipsis', () => {
    expect(truncateText('hello world', 8)).toBe('hello w…');
    expect(truncateText('short', 10)).toBe('short');
    expect(truncateText('abc', 1)).toBe('…');
  });
});
