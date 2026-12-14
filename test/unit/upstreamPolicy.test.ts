import { describe, expect, it } from 'vitest';
import {
  assertPublicAddresses,
  isBlockedIpAddress,
  isHostAllowed,
  parseUpstreamUrl,
  resolveRedirect,
} from '../../src/playback/upstreamPolicy';
import { PlayerError } from '../../src/domain/errors';

const AUDIO = ['bilivideo.com', 'bilivideo.cn'];

describe('host allowlist', () => {
  it('matches exact hosts and subdomains only', () => {
    expect(isHostAllowed('bilivideo.com', AUDIO)).toBe(true);
    expect(isHostAllowed('upos-sz.bilivideo.com', AUDIO)).toBe(true);
    expect(isHostAllowed('evilbilivideo.com', AUDIO)).toBe(false);
    expect(isHostAllowed('bilivideo.com.evil.com', AUDIO)).toBe(false);
  });
});

describe('parseUpstreamUrl', () => {
  it('accepts HTTPS URLs on allowed hosts', () => {
    const url = parseUpstreamUrl('https://upos.example.bilivideo.com/a.m4s', AUDIO);
    expect(url.hostname).toBe('upos.example.bilivideo.com');
  });

  it('rejects http, userinfo and foreign hosts', () => {
    expect(() => parseUpstreamUrl('http://upos.bilivideo.com/a', AUDIO)).toThrow(PlayerError);
    expect(() => parseUpstreamUrl('https://user:pass@upos.bilivideo.com/a', AUDIO)).toThrow(
      PlayerError,
    );
    expect(() => parseUpstreamUrl('https://evil.com/a', AUDIO)).toThrow(PlayerError);
  });

  it('revalidates redirect targets', () => {
    const current = new URL('https://upos.bilivideo.com/a');
    expect(resolveRedirect(current, '/b', AUDIO).toString()).toBe('https://upos.bilivideo.com/b');
    expect(() => resolveRedirect(current, 'https://evil.com/b', AUDIO)).toThrow(PlayerError);
    expect(() => resolveRedirect(current, 'http://upos.bilivideo.com/b', AUDIO)).toThrow(
      PlayerError,
    );
  });
});

describe('isBlockedIpAddress', () => {
  it('blocks loopback, private, link-local, CGNAT and metadata addresses', () => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '192.0.2.10',
      '198.51.100.1',
      '203.0.113.1',
      '::1',
      '::',
      'fe80::1',
      'fc00::1',
      'fd12::1',
      'ff02::1',
      '::ffff:127.0.0.1',
      'not-an-ip',
    ]) {
      expect(isBlockedIpAddress(address), address).toBe(true);
    }
  });

  it('allows public addresses', () => {
    for (const address of ['1.1.1.1', '8.8.8.8', '223.5.5.5', '2001:4860:4860::8888']) {
      expect(isBlockedIpAddress(address), address).toBe(false);
    }
  });
});

describe('assertPublicAddresses', () => {
  it('rejects empty and blocked resolution results', () => {
    expect(() => assertPublicAddresses([])).toThrow(PlayerError);
    expect(() => assertPublicAddresses(['127.0.0.1'])).toThrow(PlayerError);
  });

  it('accepts public addresses', () => {
    expect(() => assertPublicAddresses(['1.1.1.1', '2001:4860:4860::8888'])).not.toThrow();
  });
});
