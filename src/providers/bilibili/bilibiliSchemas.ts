export type ApiRecord = Record<string, unknown>;

export function asRecord(value: unknown): ApiRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as ApiRecord)
    : null;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function readString(record: ApiRecord, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function readNumber(record: ApiRecord, key: string): number | undefined {
  const value = record[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function readInt(record: ApiRecord, key: string): number | undefined {
  const value = readNumber(record, key);
  return value === undefined ? undefined : Math.trunc(value);
}

export function readBoolean(record: ApiRecord, key: string): boolean | undefined {
  const value = record[key];
  return typeof value === 'boolean' ? value : undefined;
}

import { isHostAllowed } from '../../utils/urlPolicy';

const HTTPS_UPGRADE_HOSTS: readonly string[] = [
  'hdslb.com',
  'biliimg.com',
  'bilivideo.com',
  'bilivideo.cn',
  'bilibili.com',
];

/** Accepts protocol-relative and absolute http(s) URLs; rejects everything else. */
export function normalizeHttpUrl(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  let value = raw.trim();
  if (!value) {
    return undefined;
  }
  if (value.startsWith('//')) {
    value = `https:${value}`;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return undefined;
    }
    if (url.protocol === 'http:' && isHostAllowed(url.hostname, HTTPS_UPGRADE_HOSTS)) {
      url.protocol = 'https:';
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

/** Turns a Bilibili API code into a stable, user-safe message. */
export function mapApiCodeToErrorCode(code: number): string {
  switch (code) {
    case -101:
    case -111:
      return 'LOGIN_REQUIRED';
    case -400:
      return 'INVALID_INPUT';
    case -403:
      return 'ACCESS_DENIED';
    case -404:
      return 'VIDEO_NOT_FOUND';
    case -412:
    case -509:
      return 'RATE_LIMITED';
    case 62002:
    case 62004:
      return 'VIDEO_UNAVAILABLE';
    case 87007:
    case 87008:
      return 'ACCESS_DENIED';
    default:
      return 'UNKNOWN';
  }
}
