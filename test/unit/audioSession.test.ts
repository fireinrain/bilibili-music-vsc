import { describe, expect, it } from 'vitest';
import { AudioSession } from '../../src/playback/audioSession';
import { isSessionToken } from '../../src/playback/sessionToken';

describe('AudioSession', () => {
  it('creates a well-formed token', () => {
    const session = new AudioSession({ kind: 'media', sourceUrl: 'https://x.bilivideo.com/a' });
    expect(isSessionToken(session.token)).toBe(true);
    expect(session.isDisposed).toBe(false);
  });

  it('compares tokens safely', () => {
    const session = new AudioSession({
      kind: 'media',
      sourceUrl: 'https://x.bilivideo.com/a',
      token: 'A'.repeat(43),
    });
    expect(session.isToken('A'.repeat(43))).toBe(true);
    expect(session.isToken('B'.repeat(43))).toBe(false);
    expect(session.isToken('short')).toBe(false);
  });

  it('copies backup URLs', () => {
    const backups = ['https://x.bilivideo.com/b'];
    const session = new AudioSession({
      kind: 'media',
      sourceUrl: 'https://x.bilivideo.com/a',
      backupUrls: backups,
    });
    backups.push('https://x.bilivideo.com/c');
    expect(session.backupUrls).toEqual(['https://x.bilivideo.com/b']);
  });

  it('aborts once on dispose', () => {
    const session = new AudioSession({ kind: 'cover', sourceUrl: 'https://i0.hdslb.com/a.jpg' });
    expect(session.signal.aborted).toBe(false);
    session.dispose();
    expect(session.signal.aborted).toBe(true);
    expect(session.isDisposed).toBe(true);
    session.dispose();
    expect(session.signal.aborted).toBe(true);
  });
});
