import { PlayerError } from '../domain/errors';
import {
  buildCookieHeader,
  hasRequiredCredentials,
  type BiliSessionSecrets,
} from '../domain/session';
import type { QrCodeSession, QrPollResult } from '../providers/bilibili/bilibiliPassport';
import type { SecretRepository } from '../storage/secretRepository';

export interface AccountInfo {
  isLogin: boolean;
  mid?: number;
  uname?: string;
  faceUrl?: string;
}

export interface AccountProvider {
  fetchAccount(signal?: AbortSignal): Promise<AccountInfo>;
}

export interface PassportLike {
  generateQrCode(signal?: AbortSignal): Promise<QrCodeSession>;
  pollQrCode(qrcodeKey: string, signal?: AbortSignal): Promise<QrPollResult>;
  logout(cookieHeader: string, csrfToken: string, signal?: AbortSignal): Promise<void>;
}

export interface SessionState {
  credentials: BiliSessionSecrets | null;
  account: AccountInfo | null;
}

export interface SessionServiceOptions {
  secrets: SecretRepository;
  passport?: PassportLike;
  account?: AccountProvider;
  onChange?: (state: SessionState) => void;
}

/** Owns the login state. Credentials only ever live in memory and SecretStorage. */
export class SessionService {
  private readonly secrets: SecretRepository;
  private readonly passport: PassportLike | undefined;
  private readonly account: AccountProvider | undefined;
  private readonly onChange: ((state: SessionState) => void) | undefined;

  private credentials: BiliSessionSecrets | null = null;
  private accountInfo: AccountInfo | null = null;

  constructor(options: SessionServiceOptions) {
    this.secrets = options.secrets;
    this.passport = options.passport;
    this.account = options.account;
    this.onChange = options.onChange;
  }

  get state(): SessionState {
    return { credentials: this.credentials, account: this.accountInfo };
  }

  get cookieHeader(): string | undefined {
    return this.credentials ? buildCookieHeader(this.credentials) : undefined;
  }

  get canMutate(): boolean {
    return Boolean(this.credentials?.biliJct);
  }

  get csrfToken(): string | undefined {
    return this.credentials?.biliJct;
  }

  async initialize(signal?: AbortSignal): Promise<SessionState> {
    this.credentials = await this.secrets.load();
    if (this.credentials) {
      await this.refreshAccount(signal);
    } else {
      this.accountInfo = null;
    }
    return this.emit();
  }

  /** Loads local credentials without any network request. */
  async loadCredentials(): Promise<SessionState> {
    this.credentials = await this.secrets.load();
    return this.emit();
  }

  async clearCookie(): Promise<SessionState> {
    await this.secrets.clear();
    this.credentials = null;
    this.accountInfo = null;
    return this.emit();
  }

  async setCookie(rawCookie: string, signal?: AbortSignal): Promise<SessionState> {
    const parsed = parseCookieString(rawCookie);
    if (!parsed) {
      throw new PlayerError(
        'INVALID_INPUT',
        'Cookie 需要包含 SESSDATA、bili_jct 与 DedeUserID。',
      );
    }
    await this.secrets.save(parsed);
    this.credentials = parsed;
    await this.refreshAccount(signal);
    return this.emit();
  }

  async beginQrLogin(signal?: AbortSignal): Promise<QrCodeSession> {
    if (!this.passport) {
      throw new PlayerError('API_NOT_ALLOWED', '二维码登录当前不可用。');
    }
    return this.passport.generateQrCode(signal);
  }

  async pollQrLogin(qrcodeKey: string, signal?: AbortSignal): Promise<QrPollResult> {
    if (!this.passport) {
      throw new PlayerError('API_NOT_ALLOWED', '二维码登录当前不可用。');
    }
    const result = await this.passport.pollQrCode(qrcodeKey, signal);
    if (result.status === 'confirmed' && result.credentials) {
      await this.secrets.save(result.credentials);
      this.credentials = result.credentials;
      await this.refreshAccount(signal);
      this.emit();
    }
    return result;
  }

  async logout(signal?: AbortSignal): Promise<void> {
    const credentials = this.credentials;
    try {
      if (credentials && this.passport && credentials.biliJct) {
        await this.passport.logout(buildCookieHeader(credentials), credentials.biliJct, signal);
      }
    } finally {
      await this.secrets.clear();
      this.credentials = null;
      this.accountInfo = null;
      this.emit();
    }
  }

  private async refreshAccount(signal?: AbortSignal): Promise<void> {
    if (!this.account) {
      this.accountInfo = null;
      return;
    }
    try {
      this.accountInfo = await this.account.fetchAccount(signal);
    } catch {
      this.accountInfo = null;
    }
  }

  private emit(): SessionState {
    const state = this.state;
    this.onChange?.(state);
    return state;
  }
}

/** Extracts the three credentials from a pasted Cookie header. */
export function parseCookieString(raw: string): BiliSessionSecrets | null {
  const values = new Map<string, string>();
  for (const part of raw.split(';')) {
    const equals = part.indexOf('=');
    if (equals <= 0) {
      continue;
    }
    const name = part.slice(0, equals).trim();
    const value = part.slice(equals + 1).trim();
    if (name && value) {
      values.set(name, value);
    }
  }

  const read = (name: string): string => {
    const exact = values.get(name);
    if (exact) {
      return exact;
    }
    const lower = name.toLowerCase();
    for (const [key, value] of values) {
      if (key.toLowerCase() === lower) {
        return value;
      }
    }
    return '';
  };

  const secrets: BiliSessionSecrets = {
    sessData: read('SESSDATA'),
    biliJct: read('bili_jct'),
    dedeUserId: read('DedeUserID'),
  };
  return hasRequiredCredentials(secrets) ? secrets : null;
}
