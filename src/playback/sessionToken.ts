import { randomBytes } from 'node:crypto';

export const SESSION_TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type RandomBytes = (size: number) => Buffer;

/** 256-bit CSPRNG token, base64url encoded (43 characters). */
export function createSessionToken(random: RandomBytes = randomBytes): string {
  return random(SESSION_TOKEN_BYTES).toString('base64url');
}

export function isSessionToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}
