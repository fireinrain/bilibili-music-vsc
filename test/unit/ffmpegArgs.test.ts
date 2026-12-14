import { describe, expect, it } from 'vitest';
import {
  buildFfmpegTranscodeArgs,
  sanitizeFfmpegStderr,
} from '../../src/playback/ffmpegArgs';

describe('buildFfmpegTranscodeArgs', () => {
  it('streams audio-only MP3 from stdin to stdout', () => {
    const args = buildFfmpegTranscodeArgs();
    expect(args).toContain('-vn');
    expect(args).toContain('-map');
    expect(args[args.indexOf('-map') + 1]).toBe('0:a:0');
    expect(args[args.indexOf('-i') + 1]).toBe('pipe:0');
    expect(args).toContain('-f');
    expect(args[args.indexOf('-f') + 1]).toBe('mp3');
    expect(args).toContain('libmp3lame');
    expect(args[args.length - 1]).toBe('pipe:1');
  });

  it('adds bitrate and sample rate options', () => {
    const args = buildFfmpegTranscodeArgs({ bitrateKbps: 192, sampleRate: 44100 });
    expect(args[args.indexOf('-b:a') + 1]).toBe('192k');
    expect(args[args.indexOf('-ar') + 1]).toBe('44100');
  });

  it('discards earlier audio when starting mid-track', () => {
    const args = buildFfmpegTranscodeArgs({ startSeconds: 42 });
    const ssIndex = args.indexOf('-ss');
    expect(ssIndex).toBeGreaterThan(args.indexOf('-i'));
    expect(args[ssIndex + 1]).toBe('42');
  });
});

describe('sanitizeFfmpegStderr', () => {
  it('redacts URLs, headers and credentials', () => {
    const text =
      'error opening https://secret.example/audio.m4s?token=abc Cookie: SESSDATA=xyz; foo Authorization: Bearer 123 SESSDATA=leak';
    const sanitized = sanitizeFfmpegStderr(text);
    expect(sanitized).not.toContain('secret.example');
    expect(sanitized).not.toContain('xyz');
    expect(sanitized).not.toContain('Bearer 123');
    expect(sanitized).toContain('<url>');
    expect(sanitized).toContain('<redacted>');
  });

  it('collapses whitespace and enforces a length limit', () => {
    const sanitized = sanitizeFfmpegStderr('a\n\n  b\t c', 4);
    expect(sanitized).toBe('a b ');
    expect(sanitizeFfmpegStderr('a\n b').length).toBeLessThanOrEqual(4096);
  });
});
