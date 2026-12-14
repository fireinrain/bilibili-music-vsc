import type { AccountInfo, AccountProvider } from '../../application/sessionService';
import type { BilibiliJsonClient } from './bilibiliHttpClient';
import { asRecord, normalizeHttpUrl, readInt, readString } from './bilibiliSchemas';

/** Reads the logged-in account from `/x/web-interface/nav`. */
export class BilibiliAccountProvider implements AccountProvider {
  private readonly http: BilibiliJsonClient;

  constructor(http: BilibiliJsonClient) {
    this.http = http;
  }

  async fetchAccount(signal?: AbortSignal): Promise<AccountInfo> {
    const json = await this.http.getJson('/x/web-interface/nav', { signal });
    const data = asRecord(json.data);
    if (!data || data.isLogin !== true) {
      return { isLogin: false };
    }
    const account: AccountInfo = { isLogin: true };
    const mid = readInt(data, 'mid');
    if (mid !== undefined) {
      account.mid = mid;
    }
    const uname = readString(data, 'uname');
    if (uname) {
      account.uname = uname;
    }
    const face = readString(data, 'face');
    const faceUrl = normalizeHttpUrl(face);
    if (faceUrl) {
      account.faceUrl = faceUrl;
    }
    return account;
  }
}
