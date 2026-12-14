import { describe, expect, it } from 'vitest';
import { BilibiliAccountProvider } from '../../src/providers/bilibili/bilibiliAccount';
import type { BilibiliJsonClient } from '../../src/providers/bilibili/bilibiliHttpClient';

function client(data: unknown): BilibiliJsonClient {
  return {
    getJson: () => Promise.resolve({ code: 0, data }),
  };
}

describe('BilibiliAccountProvider', () => {
  it('maps a logged-in nav response', async () => {
    const provider = new BilibiliAccountProvider(
      client({
        isLogin: true,
        mid: 42,
        uname: 'Alice',
        face: 'https://i0.hdslb.com/face.jpg',
      }),
    );
    await expect(provider.fetchAccount()).resolves.toEqual({
      isLogin: true,
      mid: 42,
      uname: 'Alice',
      faceUrl: 'https://i0.hdslb.com/face.jpg',
    });
  });

  it('handles anonymous or malformed responses', async () => {
    await expect(new BilibiliAccountProvider(client({ isLogin: false })).fetchAccount()).resolves.toEqual({
      isLogin: false,
    });
    await expect(new BilibiliAccountProvider(client(undefined)).fetchAccount()).resolves.toEqual({
      isLogin: false,
    });
  });
});
