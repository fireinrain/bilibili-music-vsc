import type { MediaInput } from '../../domain/models';
import { parseBilibiliInput } from './bilibiliUrlParser';

export type SearchInput =
  | { kind: 'media'; media: MediaInput }
  | { kind: 'keyword' }
  | { kind: 'invalid' };

/** True when the value clearly intends to be a Bilibili video reference. */
export function looksLikeMediaInput(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  if (/^BV[0-9A-Za-z]{0,10}$/.test(trimmed) || /^av\d*$/i.test(trimmed)) {
    return true;
  }
  return /^(https?:\/\/)?(b23\.tv|(www\.|m\.)?bilibili\.com)\//i.test(trimmed);
}

/**
 * Treats a search box value as a Bilibili video identifier when possible.
 * Bare hosts like `b23.tv/abc` are upgraded to HTTPS first. Values that look
 * like a video reference but fail validation are reported as `invalid` so the
 * caller can show a hint without making a request.
 */
export function classifySearchInput(value: string): SearchInput {
  const trimmed = value.trim();
  if (!trimmed) {
    return { kind: 'keyword' };
  }

  let candidate = trimmed;
  if (/^(b23\.tv|www\.bilibili\.com|m\.bilibili\.com)\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    return { kind: 'media', media: parseBilibiliInput(candidate) };
  } catch {
    return looksLikeMediaInput(candidate) ? { kind: 'invalid' } : { kind: 'keyword' };
  }
}
