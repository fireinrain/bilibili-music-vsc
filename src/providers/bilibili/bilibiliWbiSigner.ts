import { createHash } from 'node:crypto';

/** Permutation table used by Bilibili's wbi signing. */
export const WBI_MIXIN_KEY_TABLE: readonly number[] = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29,
  28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25,
  54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];

export function extractWbiKey(iconUrl: string): string {
  try {
    const path = new URL(iconUrl).pathname;
    const name = path.split('/').pop() ?? '';
    return name.replace(/\.[^.]+$/, '');
  } catch {
    return '';
  }
}

export function buildMixinKey(imgKey: string, subKey: string): string {
  const raw = imgKey + subKey;
  let result = '';
  for (const index of WBI_MIXIN_KEY_TABLE) {
    const char = raw[index];
    if (char === undefined) {
      continue;
    }
    result += char;
    if (result.length >= 32) {
      break;
    }
  }
  return result;
}

export type WbiParamValue = string | number | boolean | null | undefined;

export function signWbiQuery(
  params: Readonly<Record<string, WbiParamValue>>,
  imgKey: string,
  subKey: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000),
): Record<string, string> {
  const mixinKey = buildMixinKey(imgKey, subKey);
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue;
    }
    normalized[key] = String(value).replace(/[!'()*]/g, '');
  }
  normalized.wts = String(timestampSeconds);

  const query = Object.keys(normalized)
    .sort()
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(normalized[key] ?? '')}`)
    .join('&');
  const wRid = createHash('md5').update(query + mixinKey).digest('hex');

  return { ...normalized, w_rid: wRid };
}
