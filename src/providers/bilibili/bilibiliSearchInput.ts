import type { MediaInput } from '../../domain/models';
import { parseBilibiliInput } from './bilibiliUrlParser';

export type SearchInput =
  | { kind: 'media'; media: MediaInput }
  | { kind: 'keyword' };

/**
 * Treats a search box value as a Bilibili video identifier when possible.
 * Bare hosts like `b23.tv/abc` are upgraded to HTTPS first.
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
    return { kind: 'keyword' };
  }
}
