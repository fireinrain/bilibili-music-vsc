import { describe, expect, it } from 'vitest';
import { sanitizeLog } from '../../src/utils/logSanitizer';

describe('sanitizeLog', () => {
  it('removes URLs', () => {
    const result = sanitizeLog('failed to open https://secret.example/audio.m4s?token=abc');
    expect(result).not.toContain('secret.example');
    expect(result).toContain('<url>');
  });

  it('removes headers and credentials', () => {
    expect(sanitizeLog('Cookie: SESSDATA=abc; bili_jct=def')).toBe('<header>');
    expect(sanitizeLog('Authorization: Bearer xyz')).toBe('<header>');

    const credentials = sanitizeLog('SESSDATA=leak bili_jct=other');
    expect(credentials).not.toContain('leak');
    expect(credentials).not.toContain('other');
    expect(credentials).toContain('<credential>');
  });

  it('collapses whitespace and enforces a limit', () => {
    expect(sanitizeLog('a\n\n  b\t c')).toBe('a b c');
    expect(sanitizeLog('abcdef', 3)).toBe('abc');
  });
});
