import { hasRequiredCredentials, type BiliSessionSecrets } from '../domain/session';

export const BILI_SESSION_SECRET_KEY = 'bilibiliAudio.session';

export interface SecretStore {
  get(key: string): PromiseLike<string | undefined>;
  store(key: string, value: string): PromiseLike<void>;
  delete(key: string): PromiseLike<void>;
}

function parseSecrets(raw: string | undefined): BiliSessionSecrets | null {
  if (!raw) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const record = value as Record<string, unknown>;
    const sessData = typeof record.sessData === 'string' ? record.sessData : '';
    const biliJct = typeof record.biliJct === 'string' ? record.biliJct : '';
    const dedeUserId = typeof record.dedeUserId === 'string' ? record.dedeUserId : '';
    const refreshToken =
      typeof record.refreshToken === 'string' && record.refreshToken
        ? record.refreshToken
        : undefined;
    const secrets: BiliSessionSecrets = { sessData, biliJct, dedeUserId };
    if (refreshToken) {
      secrets.refreshToken = refreshToken;
    }
    return hasRequiredCredentials(secrets) ? secrets : null;
  } catch {
    return null;
  }
}

export class SecretRepository {
  private cache: BiliSessionSecrets | null = null;
  private loaded = false;
  private readonly store: SecretStore;

  constructor(store: SecretStore) {
    this.store = store;
  }

  get cached(): BiliSessionSecrets | null {
    return this.cache;
  }

  async load(): Promise<BiliSessionSecrets | null> {
    if (this.loaded) {
      return this.cache;
    }
    this.cache = parseSecrets(await this.store.get(BILI_SESSION_SECRET_KEY));
    this.loaded = true;
    return this.cache;
  }

  async save(secrets: BiliSessionSecrets): Promise<void> {
    if (!hasRequiredCredentials(secrets)) {
      throw new Error('Missing required Bilibili credentials.');
    }
    const normalized: BiliSessionSecrets = {
      sessData: secrets.sessData,
      biliJct: secrets.biliJct,
      dedeUserId: secrets.dedeUserId,
    };
    if (secrets.refreshToken) {
      normalized.refreshToken = secrets.refreshToken;
    }
    this.cache = normalized;
    this.loaded = true;
    await this.store.store(BILI_SESSION_SECRET_KEY, JSON.stringify(normalized));
  }

  async clear(): Promise<void> {
    this.cache = null;
    this.loaded = true;
    await this.store.delete(BILI_SESSION_SECRET_KEY);
  }
}
