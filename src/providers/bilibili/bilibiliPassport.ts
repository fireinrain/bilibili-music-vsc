import { PlayerError } from '../../domain/errors';
import type { BiliSessionSecrets } from '../../domain/session';
import type { BilibiliFullClient, BilibiliRequestOptions } from './bilibiliHttpClient';
import { asRecord, readInt, readString } from './bilibiliSchemas';

export const PASSPORT_BASE_URL = 'https://passport.bilibili.com';

export interface QrCodeSession {
  url: string;
  qrcodeKey: string;
}

export type QrPollStatus = 'pending' | 'scanned' | 'confirmed' | 'expired' | 'error';

export interface QrPollResult {
  status: QrPollStatus;
  message: string;
  credentials?: BiliSessionSecrets;
}

export interface PassportProviderOptions {
  http: BilibiliFullClient;
}

export class PassportProvider {
  private readonly http: BilibiliFullClient;

  constructor(options: PassportProviderOptions) {
    this.http = options.http;
  }

  async generateQrCode(signal?: AbortSignal): Promise<QrCodeSession> {
    const { json } = await this.http.getJsonWithHeaders(
      '/x/passport-login/web/qrcode/generate',
      { baseUrl: PASSPORT_BASE_URL, anonymous: true, signal },
    );
    const data = asRecord(json.data);
    const url = data ? readString(data, 'url') : undefined;
    const qrcodeKey = data ? readString(data, 'qrcode_key') : undefined;
    if (!url || !qrcodeKey) {
      throw new PlayerError('NETWORK_ERROR', '二维码生成失败。');
    }
    return { url, qrcodeKey };
  }

  async pollQrCode(qrcodeKey: string, signal?: AbortSignal): Promise<QrPollResult> {
    const { json, headers } = await this.http.getJsonWithHeaders(
      '/x/passport-login/web/qrcode/poll',
      {
        baseUrl: PASSPORT_BASE_URL,
        query: { qrcode_key: qrcodeKey },
        anonymous: true,
        signal,
      },
    );
    const data = asRecord(json.data);
    const code = (data && readInt(data, 'code')) ?? -1;
    const message = (data && readString(data, 'message')) ?? '';

    switch (code) {
      case 0: {
        const cookies = parseSetCookieHeaders(headers);
        const sessData = cookies.get('SESSDATA') ?? '';
        const biliJct = cookies.get('bili_jct') ?? '';
        const dedeUserId = cookies.get('DedeUserID') ?? '';
        if (!sessData || !biliJct || !dedeUserId) {
          throw new PlayerError('LOGIN_REQUIRED', '登录成功但凭据缺失，请重试。');
        }
        const credentials: BiliSessionSecrets = { sessData, biliJct, dedeUserId };
        const refreshToken = data ? readString(data, 'refresh_token') : undefined;
        if (refreshToken) {
          credentials.refreshToken = refreshToken;
        }
        return { status: 'confirmed', message: message || '登录成功', credentials };
      }
      case 86101:
        return { status: 'pending', message: message || '等待扫码' };
      case 86090:
        return { status: 'scanned', message: message || '已扫码，等待确认' };
      case 86038:
        return { status: 'expired', message: message || '二维码已过期' };
      default:
        return { status: 'error', message: message || `未知登录状态 (${code})` };
    }
  }

  async logout(cookieHeader: string, csrfToken: string, signal?: AbortSignal): Promise<void> {
    const options: BilibiliRequestOptions = {
      baseUrl: PASSPORT_BASE_URL,
      anonymous: true,
      headers: { Cookie: cookieHeader },
      signal,
    };
    await this.http.postForm(
      '/login/exit/v2',
      { biliCSRF: csrfToken, gourl: 'https://www.bilibili.com/' },
      options,
    );
  }
}

const COOKIE_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** Parses Set-Cookie headers without assuming `Headers.getSetCookie` exists. */
export function parseSetCookieHeaders(headers: Headers): Map<string, string> {
  const result = new Map<string, string>();
  const maybeGetSetCookie = (headers as Headers & { getSetCookie?: () => string[] })
    .getSetCookie;
  const rawLines =
    typeof maybeGetSetCookie === 'function'
      ? maybeGetSetCookie.call(headers)
      : [headers.get('set-cookie') ?? ''];
  const lines = rawLines.flatMap(splitCombinedSetCookie);

  for (const line of lines) {
    const pair = line.split(';')[0];
    if (!pair) {
      continue;
    }
    const equals = pair.indexOf('=');
    if (equals <= 0) {
      continue;
    }
    const name = pair.slice(0, equals).trim();
    const value = pair.slice(equals + 1).trim();
    if (name && value && COOKIE_NAME_PATTERN.test(name)) {
      result.set(name, value);
    }
  }
  return result;
}

function splitCombinedSetCookie(value: string): string[] {
  if (!value) {
    return [];
  }
  return value.split(/,\s*(?=[^;,=\s]+=)/);
}
