import { describe, expect, it } from 'vitest';
import {
  PASSPORT_BASE_URL,
  PassportProvider,
  parseSetCookieHeaders,
} from '../../src/providers/bilibili/bilibiliPassport';
import type {
  BilibiliFullClient,
  BilibiliJsonResponse,
  BilibiliRequestOptions,
} from '../../src/providers/bilibili/bilibiliHttpClient';

interface Captured {
  path: string;
  options: BilibiliRequestOptions | undefined;
  form?: Record<string, string>;
}

function fakeClient(
  responses: Array<Partial<BilibiliJsonResponse> | Error>,
): { client: BilibiliFullClient; calls: Captured[] } {
  const calls: Captured[] = [];
  const client: BilibiliFullClient = {
    getJson: () => Promise.resolve({ code: 0 }),
    getJsonWithHeaders(path, options): Promise<BilibiliJsonResponse> {
      calls.push({ path, options });
      const next = responses.shift();
      if (!next) {
        return Promise.reject(new Error('no response'));
      }
      if (next instanceof Error) {
        return Promise.reject(next);
      }
      return Promise.resolve({
        json: next.json ?? { code: 0, data: {} },
        headers: next.headers ?? new Headers(),
      });
    },
    postForm(path, form, options): Promise<Record<string, unknown>> {
      calls.push({ path, options, form: { ...form } });
      const next = responses.shift();
      if (!next) {
        return Promise.reject(new Error('no response'));
      }
      if (next instanceof Error) {
        return Promise.reject(next);
      }
      return Promise.resolve(next.json ?? { code: 0 });
    },
  };
  return { client, calls };
}

describe('PassportProvider', () => {
  it('generates a QR session', async () => {
    const { client, calls } = fakeClient([
      { json: { code: 0, data: { url: 'https://qr.bilibili.com/x', qrcode_key: 'key-1' } } },
    ]);
    const provider = new PassportProvider({ http: client });
    await expect(provider.generateQrCode()).resolves.toEqual({
      url: 'https://qr.bilibili.com/x',
      qrcodeKey: 'key-1',
    });
    expect(calls[0]?.options?.baseUrl).toBe(PASSPORT_BASE_URL);
    expect(calls[0]?.options?.anonymous).toBe(true);
  });

  it('maps polling states', async () => {
    const cases: Array<[number, string]> = [
      [86101, 'pending'],
      [86090, 'scanned'],
      [86038, 'expired'],
      [12345, 'error'],
    ];
    for (const [code, expected] of cases) {
      const { client } = fakeClient([{ json: { code: 0, data: { code, message: 'm' } } }]);
      const provider = new PassportProvider({ http: client });
      await expect(provider.pollQrCode('key')).resolves.toMatchObject({ status: expected });
    }
  });

  it('extracts credentials from cookies on success', async () => {
    const headers = new Headers({
      'set-cookie':
        'SESSDATA=sess%2Cvalue; Path=/; Domain=.bilibili.com, bili_jct=jct; Path=/, DedeUserID=42; Path=/',
    });
    const { client } = fakeClient([
      {
        json: { code: 0, data: { code: 0, message: 'ok', refresh_token: 'refresh' } },
        headers,
      },
    ]);
    const provider = new PassportProvider({ http: client });
    const result = await provider.pollQrCode('key');
    expect(result.status).toBe('confirmed');
    expect(result.credentials).toEqual({
      sessData: 'sess%2Cvalue',
      biliJct: 'jct',
      dedeUserId: '42',
      refreshToken: 'refresh',
    });
  });

  it('fails when the success response lacks credentials', async () => {
    const { client } = fakeClient([
      { json: { code: 0, data: { code: 0, message: 'ok' } }, headers: new Headers() },
    ]);
    const provider = new PassportProvider({ http: client });
    await expect(provider.pollQrCode('key')).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' });
  });

  it('posts the logout form with CSRF and cookie', async () => {
    const { client, calls } = fakeClient([{ json: { code: 0, status: true } }]);
    const provider = new PassportProvider({ http: client });
    await provider.logout('SESSDATA=x; bili_jct=y', 'csrf');
    expect(calls[0]?.path).toBe('/login/exit/v2');
    expect(calls[0]?.form).toEqual({ biliCSRF: 'csrf', gourl: 'https://www.bilibili.com/' });
    expect(calls[0]?.options?.headers).toEqual({ Cookie: 'SESSDATA=x; bili_jct=y' });
  });
});

describe('parseSetCookieHeaders', () => {
  it('parses combined set-cookie headers', () => {
    const headers = new Headers({
      'set-cookie': 'a=1; Path=/, b=2; Path=/, c=3',
    });
    const parsed = parseSetCookieHeaders(headers);
    expect(parsed.get('a')).toBe('1');
    expect(parsed.get('b')).toBe('2');
    expect(parsed.get('c')).toBe('3');
  });

  it('ignores malformed entries', () => {
    const headers = new Headers({ 'set-cookie': 'no-equals, =empty, ok=1' });
    const parsed = parseSetCookieHeaders(headers);
    expect(parsed.get('ok')).toBe('1');
    expect(parsed.size).toBe(1);
  });
});
