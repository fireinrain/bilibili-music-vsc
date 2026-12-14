import { PlayerError } from '../../domain/errors';
import { DEFAULT_USER_AGENT, type FetchLike } from './bilibiliHttpClient';

const MAX_REDIRECTS = 3;
const ALLOWED_HOSTS = new Set(['b23.tv', 'www.bilibili.com', 'm.bilibili.com', 'bilibili.com']);

/**
 * Expands a b23.tv short link into a Bilibili video URL.
 * Every redirect hop is re-validated: HTTPS only, no userinfo, Bilibili hosts only.
 */
export async function expandBilibiliShortLink(
  shortUrl: string,
  fetchImpl: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<string> {
  let current = shortUrl;
  const initial = parseAllowedUrl(current);
  if (initial.hostname !== 'b23.tv') {
    return current;
  }

  for (let hop = 0; hop < MAX_REDIRECTS; hop += 1) {
    const url = parseAllowedUrl(current);
    if (url.hostname !== 'b23.tv') {
      return current;
    }

    const response = await fetchImpl(current, {
      method: 'GET',
      redirect: 'manual',
      signal,
      headers: { 'User-Agent': DEFAULT_USER_AGENT },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new PlayerError('UNSUPPORTED_URL', '短链接没有返回目标地址。');
      }
      const next = new URL(location, url).toString();
      parseAllowedUrl(next);
      current = next;
      continue;
    }

    if (!response.ok) {
      throw new PlayerError('NETWORK_ERROR', '短链接展开失败。');
    }
    throw new PlayerError('UNSUPPORTED_URL', '短链接没有跳转到视频页面。');
  }

  throw new PlayerError('UNSUPPORTED_URL', '短链接重定向次数过多。');
}

function parseAllowedUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PlayerError('UNSUPPORTED_URL', '短链接格式无效。');
  }
  if (url.protocol !== 'https:') {
    throw new PlayerError('UNSUPPORTED_URL', '只支持 HTTPS 链接。');
  }
  if (url.username || url.password) {
    throw new PlayerError('UNSUPPORTED_URL', '链接不能包含用户信息。');
  }
  if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) {
    throw new PlayerError('UNSUPPORTED_URL', '短链接跳转到了非 B 站域名。');
  }
  return url;
}
