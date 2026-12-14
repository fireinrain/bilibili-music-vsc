import { describe, expect, it } from 'vitest';
import {
  SessionService,
  parseCookieString,
  type AccountInfo,
  type AccountProvider,
  type PassportLike,
  type SessionState,
} from '../../src/application/sessionService';
import { SecretRepository, type SecretStore } from '../../src/storage/secretRepository';
import type { QrCodeSession, QrPollResult } from '../../src/providers/bilibili/bilibiliPassport';

class FakeSecretStore implements SecretStore {
  values = new Map<string, string>();
  get(key: string): Promise<string | undefined> {
    return Promise.resolve(this.values.get(key));
  }
  store(key: string, value: string): Promise<void> {
    this.values.set(key, value);
    return Promise.resolve();
  }
  delete(key: string): Promise<void> {
    this.values.delete(key);
    return Promise.resolve();
  }
}

class FakePassport implements PassportLike {
  qr: QrCodeSession = { url: 'https://qr', qrcodeKey: 'key' };
  pollResult: QrPollResult = { status: 'pending', message: 'waiting' };
  logoutCalls: Array<{ cookie: string; csrf: string }> = [];
  logoutError: Error | null = null;

  generateQrCode(): Promise<QrCodeSession> {
    return Promise.resolve(this.qr);
  }
  pollQrCode(): Promise<QrPollResult> {
    return Promise.resolve(this.pollResult);
  }
  logout(cookie: string, csrf: string): Promise<void> {
    this.logoutCalls.push({ cookie, csrf });
    return this.logoutError ? Promise.reject(this.logoutError) : Promise.resolve();
  }
}

class FakeAccount implements AccountProvider {
  calls = 0;
  error: Error | null = null;
  info: AccountInfo = { isLogin: true, mid: 42, uname: 'Alice' };
  fetchAccount(): Promise<AccountInfo> {
    this.calls += 1;
    return this.error ? Promise.reject(this.error) : Promise.resolve(this.info);
  }
}

function setup(): {
  store: FakeSecretStore;
  secrets: SecretRepository;
  passport: FakePassport;
  account: FakeAccount;
  states: SessionState[];
} {
  const store = new FakeSecretStore();
  return {
    store,
    secrets: new SecretRepository(store),
    passport: new FakePassport(),
    account: new FakeAccount(),
    states: [],
  };
}

const credentials = { sessData: 'sess', biliJct: 'jct', dedeUserId: '42' };

describe('parseCookieString', () => {
  it('extracts the three credentials and ignores extra fields', () => {
    expect(parseCookieString('SESSDATA=sess; bili_jct=jct; DedeUserID=42; buvid3=x')).toEqual(
      credentials,
    );
  });

  it('matches names case-insensitively', () => {
    expect(parseCookieString('sessdata=sess; BILI_JCT=jct; dedeuserid=42')).toEqual(credentials);
  });

  it('requires all three values', () => {
    expect(parseCookieString('SESSDATA=only')).toBeNull();
    expect(parseCookieString('')).toBeNull();
    expect(parseCookieString('garbage')).toBeNull();
  });
});

describe('SessionService', () => {
  it('loads stored credentials and refreshes the account', async () => {
    const env = setup();
    await env.secrets.save(credentials);
    const service = new SessionService({
      secrets: new SecretRepository(env.store),
      account: env.account,
      onChange: (state) => env.states.push(state),
    });

    const state = await service.initialize();
    expect(state.credentials).toEqual(credentials);
    expect(state.account?.uname).toBe('Alice');
    expect(env.account.calls).toBe(1);
    expect(env.states).toHaveLength(1);
  });

  it('does not fetch an account without credentials', async () => {
    const env = setup();
    const service = new SessionService({ secrets: env.secrets, account: env.account });
    const state = await service.initialize();
    expect(state).toEqual({ credentials: null, account: null });
    expect(env.account.calls).toBe(0);
  });

  it('keeps credentials when the account request fails', async () => {
    const env = setup();
    await env.secrets.save(credentials);
    env.account.error = new Error('offline');
    const service = new SessionService({
      secrets: new SecretRepository(env.store),
      account: env.account,
    });
    const state = await service.initialize();
    expect(state.credentials).toEqual(credentials);
    expect(state.account).toBeNull();
  });

  it('sets a pasted cookie and refreshes the account', async () => {
    const env = setup();
    const service = new SessionService({ secrets: env.secrets, account: env.account });
    const state = await service.setCookie('SESSDATA=s; bili_jct=j; DedeUserID=1');
    expect(state.credentials).toEqual({ sessData: 's', biliJct: 'j', dedeUserId: '1' });
    expect(await env.secrets.load()).toEqual(state.credentials);
    expect(env.account.calls).toBe(1);
  });

  it('rejects an incomplete cookie without touching storage', async () => {
    const env = setup();
    const service = new SessionService({ secrets: env.secrets });
    await expect(service.setCookie('SESSDATA=only')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(await env.secrets.load()).toBeNull();
  });

  it('completes QR login only when confirmed', async () => {
    const env = setup();
    const service = new SessionService({
      secrets: env.secrets,
      passport: env.passport,
      account: env.account,
    });

    await expect(service.beginQrLogin()).resolves.toEqual(env.passport.qr);
    await service.pollQrLogin('key');
    expect(await env.secrets.load()).toBeNull();

    env.passport.pollResult = { status: 'confirmed', message: 'ok', credentials };
    await service.pollQrLogin('key');
    expect(await env.secrets.load()).toEqual(credentials);
    expect(env.account.calls).toBe(1);
  });

  it('reports QR login as unavailable without a passport', async () => {
    const env = setup();
    const service = new SessionService({ secrets: env.secrets });
    await expect(service.beginQrLogin()).rejects.toMatchObject({ code: 'API_NOT_ALLOWED' });
    await expect(service.pollQrLogin('key')).rejects.toMatchObject({ code: 'API_NOT_ALLOWED' });
  });

  it('loads credentials without contacting the account API', async () => {
    const env = setup();
    await env.secrets.save(credentials);
    const service = new SessionService({
      secrets: new SecretRepository(env.store),
      account: env.account,
    });
    const state = await service.loadCredentials();
    expect(state.credentials).toEqual(credentials);
    expect(env.account.calls).toBe(0);
    expect(service.canMutate).toBe(true);
    expect(service.csrfToken).toBe('jct');
  });

  it('clears the cookie locally', async () => {
    const env = setup();
    await env.secrets.save(credentials);
    const service = new SessionService({ secrets: new SecretRepository(env.store) });
    await service.loadCredentials();
    const state = await service.clearCookie();
    expect(state).toEqual({ credentials: null, account: null });
    expect(await new SecretRepository(env.store).load()).toBeNull();
  });

  it('clears local state even when remote logout fails', async () => {
    const env = setup();
    await env.secrets.save(credentials);
    env.passport.logoutError = new Error('network');
    const service = new SessionService({
      secrets: new SecretRepository(env.store),
      passport: env.passport,
      account: env.account,
    });
    await service.initialize();

    await expect(service.logout()).rejects.toThrow('network');
    expect(env.passport.logoutCalls).toEqual([
      { cookie: 'SESSDATA=sess; bili_jct=jct; DedeUserID=42', csrf: 'jct' },
    ]);
    expect(await new SecretRepository(env.store).load()).toBeNull();
    expect(service.state).toEqual({ credentials: null, account: null });
  });
});
