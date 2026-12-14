import { describe, expect, it } from 'vitest';
import { BILI_SESSION_SECRET_KEY, SecretRepository, type SecretStore } from '../../src/storage/secretRepository';
import { buildCookieHeader, hasRequiredCredentials } from '../../src/domain/session';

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

const credentials = { sessData: 'sess', biliJct: 'jct', dedeUserId: '42' };

describe('SecretRepository', () => {
  it('persists credentials as JSON under the secret key', async () => {
    const store = new FakeSecretStore();
    const repository = new SecretRepository(store);
    await repository.save({ ...credentials, refreshToken: 'refresh' });

    const raw = store.values.get(BILI_SESSION_SECRET_KEY);
    expect(raw).toBeDefined();
    expect(raw).not.toContain('undefined');
    expect(JSON.parse(raw ?? '{}')).toEqual({ ...credentials, refreshToken: 'refresh' });
  });

  it('loads and caches credentials', async () => {
    const store = new FakeSecretStore();
    const repository = new SecretRepository(store);
    await repository.save(credentials);

    const second = new SecretRepository(store);
    expect(await second.load()).toEqual(credentials);
    expect(second.cached).toEqual(credentials);
  });

  it('returns null for missing or corrupt data', async () => {
    const store = new FakeSecretStore();
    expect(await new SecretRepository(store).load()).toBeNull();

    store.values.set(BILI_SESSION_SECRET_KEY, '{not json');
    expect(await new SecretRepository(store).load()).toBeNull();

    store.values.set(BILI_SESSION_SECRET_KEY, JSON.stringify({ sessData: 'only' }));
    expect(await new SecretRepository(store).load()).toBeNull();
  });

  it('rejects incomplete credentials', async () => {
    const repository = new SecretRepository(new FakeSecretStore());
    await expect(repository.save({ sessData: 'sess', biliJct: '', dedeUserId: '' })).rejects.toThrow();
  });

  it('clears the cache and the secret store', async () => {
    const store = new FakeSecretStore();
    const repository = new SecretRepository(store);
    await repository.save(credentials);
    await repository.clear();
    expect(repository.cached).toBeNull();
    expect(store.values.has(BILI_SESSION_SECRET_KEY)).toBe(false);
  });
});

describe('session helpers', () => {
  it('builds a cookie header without empty fields', () => {
    expect(buildCookieHeader({ ...credentials })).toBe(
      'SESSDATA=sess; bili_jct=jct; DedeUserID=42',
    );
  });

  it('detects required credentials', () => {
    expect(hasRequiredCredentials({ ...credentials })).toBe(true);
    expect(hasRequiredCredentials({ sessData: '', biliJct: '', dedeUserId: '' })).toBe(false);
  });
});
