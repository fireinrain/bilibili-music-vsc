import { isIP } from 'node:net';
import { PlayerError } from '../domain/errors';
import { isHostAllowed } from '../utils/urlPolicy';

export { isHostAllowed } from '../utils/urlPolicy';

export const AUDIO_UPSTREAM_HOSTS: readonly string[] = ['bilivideo.com', 'bilivideo.cn'];
export const COVER_UPSTREAM_HOSTS: readonly string[] = ['hdslb.com', 'biliimg.com'];

/** Validates scheme, userinfo and host before any request is made. */
export function parseUpstreamUrl(raw: string, allowed: readonly string[]): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PlayerError('GATEWAY_ERROR', '上游地址无效。');
  }
  if (url.protocol !== 'https:') {
    throw new PlayerError('GATEWAY_ERROR', '上游地址必须使用 HTTPS。');
  }
  if (url.username || url.password) {
    throw new PlayerError('GATEWAY_ERROR', '上游地址不能包含用户信息。');
  }
  if (!isHostAllowed(url.hostname, allowed)) {
    throw new PlayerError('GATEWAY_ERROR', '上游域名不在允许列表内。');
  }
  return url;
}

export function resolveRedirect(current: URL, location: string, allowed: readonly string[]): URL {
  let next: URL;
  try {
    next = new URL(location, current);
  } catch {
    throw new PlayerError('GATEWAY_ERROR', '上游重定向地址无效。');
  }
  return parseUpstreamUrl(next.toString(), allowed);
}

export function isBlockedIpAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    return isBlockedIpv4(address);
  }
  if (family === 6) {
    return isBlockedIpv6(address);
  }
  return true;
}

/** Rejects private, loopback, link-local, CGNAT, metadata and reserved ranges. */
export function assertPublicAddresses(addresses: readonly string[]): void {
  if (addresses.length === 0) {
    throw new PlayerError('GATEWAY_ERROR', '无法解析上游地址。');
  }
  for (const address of addresses) {
    if (isBlockedIpAddress(address)) {
      throw new PlayerError('GATEWAY_ERROR', '上游地址指向了不允许的网络范围。');
    }
  }
}

function isBlockedIpv4(address: string): boolean {
  const parts = address.split('.').map((part) => Number(part));
  const [a, b, c] = parts;
  if (a === undefined || b === undefined || c === undefined) {
    return true;
  }
  if (a === 0 || a === 10 || a === 127) {
    return true;
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return true;
  }
  if (a === 169 && b === 254) {
    return true;
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true;
  }
  if (a === 192 && b === 168) {
    return true;
  }
  if (a === 192 && b === 0 && (c === 0 || c === 2)) {
    return true;
  }
  if (a === 198 && (b === 18 || b === 19)) {
    return true;
  }
  if (a === 198 && b === 51 && c === 100) {
    return true;
  }
  if (a === 203 && b === 0 && c === 113) {
    return true;
  }
  if (a >= 224) {
    return true;
  }
  return false;
}

function isBlockedIpv6(address: string): boolean {
  const value = address.toLowerCase();
  const mapped = extractMappedIpv4(value);
  if (mapped) {
    return isBlockedIpv4(mapped);
  }
  if (value === '::' || value === '::1') {
    return true;
  }
  const first = value.split(':')[0] ?? '';
  if (first.startsWith('fc') || first.startsWith('fd')) {
    return true;
  }
  if (/^fe[89ab]/.test(first)) {
    return true;
  }
  if (first.startsWith('ff')) {
    return true;
  }
  if (value.startsWith('2001:db8')) {
    return true;
  }
  return false;
}

function extractMappedIpv4(value: string): string | null {
  if (!value.startsWith('::ffff:')) {
    return null;
  }
  const tail = value.slice('::ffff:'.length);
  return isIP(tail) === 4 ? tail : null;
}
