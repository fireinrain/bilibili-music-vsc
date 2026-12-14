import { describe, expect, it } from 'vitest';
import {
  createSessionToken,
  isSessionToken,
  SESSION_TOKEN_BYTES,
} from '../../src/playback/sessionToken';

describe('sessionToken', () => {
  it('uses 32 random bytes and base64url encoding', () => {
    let requested = 0;
    const token = createSessionToken((size) => {
      requested = size;
      return Buffer.alloc(size, 0);
    });
    expect(requested).toBe(SESSION_TOKEN_BYTES);
    expect(token).toBe('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    expect(token).toHaveLength(43);
  });

  it('generates unique well-formed tokens', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => createSessionToken()));
    expect(tokens.size).toBe(100);
    for (const token of tokens) {
      expect(isSessionToken(token)).toBe(true);
    }
  });

  it('rejects malformed tokens', () => {
    expect(isSessionToken('')).toBe(false);
    expect(isSessionToken('short')).toBe(false);
    expect(isSessionToken('A'.repeat(43))).toBe(true);
    expect(isSessionToken('A'.repeat(42) + '!')).toBe(false);
    expect(isSessionToken(123)).toBe(false);
  });
});
