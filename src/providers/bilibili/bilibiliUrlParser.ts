import { PlayerError } from '../../domain/errors';
import type { MediaInput } from '../../domain/models';

const BVID_PATTERN = /^BV[0-9A-Za-z]{10}$/;
const AVID_PATTERN = /^av(\d+)$/i;
const VIDEO_PATH_PATTERN = /^\/video\/(BV[0-9A-Za-z]{10}|av\d+)\/?$/i;
const SHORT_HOST = 'b23.tv';
const VIDEO_HOSTS = new Set(['www.bilibili.com', 'm.bilibili.com', 'bilibili.com']);

export function parseBilibiliInput(raw: string): MediaInput {
  const input = raw.trim();
  if (!input) {
    throw new PlayerError('INVALID_INPUT', '请输入 B 站视频链接或 BV 号。');
  }

  if (BVID_PATTERN.test(input)) {
    return { kind: 'bvid', value: input };
  }

  const avidMatch = AVID_PATTERN.exec(input);
  if (avidMatch) {
    return { kind: 'avid', value: avidMatch[1] ?? '' };
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new PlayerError('UNSUPPORTED_URL', '无法识别的链接格式。');
  }

  if (url.username || url.password) {
    throw new PlayerError('UNSUPPORTED_URL', '链接不能包含用户信息。');
  }
  if (url.protocol !== 'https:') {
    throw new PlayerError('UNSUPPORTED_URL', '只支持 HTTPS 链接。');
  }

  const host = url.hostname.toLowerCase();
  if (host === SHORT_HOST) {
    return { kind: 'url', value: url.toString() };
  }

  if (!VIDEO_HOSTS.has(host)) {
    throw new PlayerError('UNSUPPORTED_URL', '只支持 bilibili.com 与 b23.tv 链接。');
  }

  const match = VIDEO_PATH_PATTERN.exec(url.pathname);
  if (!match) {
    throw new PlayerError('UNSUPPORTED_URL', '链接不是 B 站视频页面。');
  }

  const id = match[1] ?? '';
  const page = readPage(url.searchParams.get('p'));
  const bvid = BVID_PATTERN.test(id) ? id : undefined;
  const aid = bvid ? undefined : Number.parseInt(id.slice(2), 10);
  const canonicalUrl = `https://www.bilibili.com/video/${id}${page ? `?p=${page}` : ''}`;

  return {
    kind: bvid ? 'bvid' : 'avid',
    value: bvid ?? String(aid ?? 0),
    ...(page ? { page } : {}),
    canonicalUrl,
  };
}

export function isShortLink(input: MediaInput): boolean {
  return input.kind === 'url';
}

function readPage(value: string | null): number | undefined {
  if (!value) {
    return undefined;
  }
  const page = Number.parseInt(value, 10);
  return Number.isFinite(page) && page > 0 ? page : undefined;
}
