import { describe, expect, it } from 'vitest';
import { BilibiliProvider } from '../../src/providers/bilibili/bilibiliProvider';
import type {
  BilibiliJsonClient,
  BilibiliRequestOptions,
  FetchLike,
} from '../../src/providers/bilibili/bilibiliHttpClient';
import favoriteFoldersFixture from '../fixtures/bilibili/favoriteFolders.json';
import favoriteItemsFixture from '../fixtures/bilibili/favoriteItems.json';
import rankingFixture from '../fixtures/bilibili/ranking.json';

const viewData = {
  bvid: 'BV1xx411c7mD',
  aid: 170001,
  title: '测试视频',
  owner: { mid: 42, name: 'UP' },
  duration: 245,
  pages: [{ cid: 111, page: 1, part: 'P1', duration: 245 }],
};

const playurlData = {
  dash: {
    audio: [
      {
        id: 30216,
        baseUrl: 'https://upos.example.bilivideo.com/low.m4s',
        bandwidth: 64_000,
        codecs: 'mp4a.40.2',
        mimeType: 'audio/mp4',
      },
      {
        id: 30280,
        baseUrl: 'https://upos.example.bilivideo.com/high.m4s',
        bandwidth: 192_000,
        codecs: 'mp4a.40.2',
        mimeType: 'audio/mp4',
      },
    ],
  },
};

interface Call {
  path: string;
  options: BilibiliRequestOptions | undefined;
}

function fakeClient(
  handler?: (path: string, options?: BilibiliRequestOptions) => Record<string, unknown>,
): {
  client: BilibiliJsonClient;
  calls: Call[];
} {
  const calls: Call[] = [];
  const client: BilibiliJsonClient = {
    getJson(path, options) {
      calls.push({ path, options });
      if (handler) {
        return Promise.resolve(handler(path, options));
      }
      if (path.includes('/view')) {
        return Promise.resolve({ code: 0, data: viewData });
      }
      if (path.includes('/playurl')) {
        return Promise.resolve({ code: 0, data: playurlData });
      }
      return Promise.resolve({ code: 0, data: {} });
    },
  };
  return { client, calls };
}

describe('BilibiliProvider', () => {
  it('resolves a BV id through the view endpoint', async () => {
    const { client, calls } = fakeClient();
    const provider = new BilibiliProvider({ http: client });
    const metadata = await provider.resolveVideo({ kind: 'bvid', value: 'BV1xx411c7mD' });
    expect(metadata.title).toBe('测试视频');
    expect(calls[0]?.path).toBe('/x/web-interface/view');
    expect(calls[0]?.options?.query).toEqual({ bvid: 'BV1xx411c7mD' });
  });

  it('expands short links before resolving', async () => {
    const { client, calls } = fakeClient();
    const shortLinkFetch: FetchLike = () =>
      Promise.resolve(
        new Response(null, {
          status: 302,
          headers: { location: 'https://www.bilibili.com/video/BV1xx411c7mD' },
        }),
      );
    const provider = new BilibiliProvider({ http: client, shortLinkFetch });
    await provider.resolveVideo({ kind: 'url', value: 'https://b23.tv/abc' });
    expect(calls[0]?.options?.query).toEqual({ bvid: 'BV1xx411c7mD' });
  });

  it('requests only dash audio and puts the preferred track first', async () => {
    const { client, calls } = fakeClient();
    const provider = new BilibiliProvider({ http: client });
    const video = {
      providerId: 'bilibili',
      aid: 1,
      bvid: 'BV1xx411c7mD',
      title: 't',
      uploaderName: 'u',
      pages: [{ pageNumber: 1, cid: 111, title: 'P1' }],
      canonicalUrl: 'https://www.bilibili.com/video/BV1xx411c7mD',
    };
    const page = video.pages[0];
    if (!page) {
      throw new Error('missing test page');
    }
    const tracks = await provider.resolveAudioTracks(video, page, 'k192');

    expect(tracks[0]?.qualityId).toBe(30280);
    expect(calls[0]?.path).toBe('/x/player/wbi/playurl');
    expect(calls[0]?.options?.requiresWbi).toBe(true);
    expect(calls[0]?.options?.query).toMatchObject({
      bvid: 'BV1xx411c7mD',
      cid: 111,
      fnval: 4048,
      qn: 80,
    });
  });

  it('maps search results and pagination', async () => {
    const { client } = fakeClient(() => ({
      code: 0,
      data: {
        page: 1,
        numPages: 3,
        pagesize: 20,
        result: [
          {
            aid: 1,
            bvid: 'BV1',
            title: '<em>歌</em>',
            author: 'UP',
            typeid: 193,
            duration: '03:00',
          },
        ],
      },
    }));
    const provider = new BilibiliProvider({ http: client });
    const page = await provider.searchVideos('歌', 1);
    expect(page.items[0]?.title).toBe('歌');
    expect(page.hasMore).toBe(true);
  });

  it('loads ranking, favorites and suggestions', async () => {
    const { client, calls } = fakeClient((path) => {
      if (path.includes('ranking')) {
        return { code: 0, data: rankingFixture };
      }
      if (path.includes('folder')) {
        return { code: 0, data: favoriteFoldersFixture };
      }
      if (path.includes('resource/list')) {
        return { code: 0, data: favoriteItemsFixture };
      }
      if (path.includes('suggest')) {
        return {
          code: 0,
          result: { tag: [{ value: '周杰伦' }, { value: '周杰伦' }, { value: '稻香' }] },
        };
      }
      return { code: 0, data: {} };
    });
    const provider = new BilibiliProvider({ http: client });

    const ranking = await provider.musicRanking();
    expect(ranking[0]?.title).toBe('周杰伦 - 稻香');

    const folders = await provider.favoriteFolders(42);
    expect(folders).toHaveLength(2);
    expect(folders[0]?.isDefault).toBe(true);
    expect(calls.at(-1)?.options?.query).toEqual({ up_mid: 42 });

    const items = await provider.favoriteItems(1001, 2);
    expect(items.items[0]?.title).toBe('夜的钢琴曲');
    expect(items.hasMore).toBe(true);
    expect(calls.at(-1)?.options?.query).toMatchObject({ media_id: 1001, pn: 2, ps: 20 });

    const suggestions = await provider.suggest('周杰伦');
    expect(suggestions).toEqual(['周杰伦', '稻香']);
    expect(calls.at(-1)?.options?.baseUrl).toBe('https://s.search.bilibili.com');
    expect(calls.at(-1)?.options?.anonymous).toBe(true);
  });

  it('resolves and downloads subtitles', async () => {
    const { client } = fakeClient((path) => {
      if (path.includes('/x/player/wbi/v2')) {
        return {
          code: 0,
          data: {
            subtitle: {
              subtitles: [
                {
                  lan: 'zh-CN',
                  lan_doc: '中文',
                  subtitle_url: '//aisubtitle.hdslb.com/abc.json',
                },
              ],
            },
          },
        };
      }
      return { code: 0, data: {} };
    });
    const subtitleFetch: FetchLike = (url) => {
      expect(url).toBe('https://aisubtitle.hdslb.com/abc.json');
      return Promise.resolve(
        new Response(
          JSON.stringify({
            body: [
              { from: 2.5, content: 'second' },
              { from: 1, content: 'first' },
            ],
          }),
          { status: 200 },
        ),
      );
    };
    const provider = new BilibiliProvider({ http: client, subtitleFetch });
    const video = {
      providerId: 'bilibili',
      aid: 1,
      bvid: 'BV1xx411c7mD',
      title: 't',
      uploaderName: 'u',
      pages: [{ pageNumber: 1, cid: 111, title: 'P1' }],
      canonicalUrl: 'https://www.bilibili.com/video/BV1xx411c7mD',
    };
    const page = video.pages[0];
    if (!page) {
      throw new Error('missing test page');
    }

    const tracks = await provider.resolveSubtitles(video, page);
    const track = tracks[0];
    if (!track) {
      throw new Error('missing subtitle track');
    }
    expect(track.language).toBe('zh-CN');
    await expect(provider.fetchSubtitleLines(track)).resolves.toEqual([
      '[00:01.00]first',
      '[00:02.50]second',
    ]);
  });

  it('adds and removes a favorite resource', async () => {
    const calls: Array<{ path: string; form: Readonly<Record<string, string>> }> = [];
    const provider = new BilibiliProvider({
      http: {
        getJson: () => Promise.resolve({ code: 0 }),
        postForm: (path, form) => {
          calls.push({ path, form });
          return Promise.resolve({ code: 0 });
        },
      },
    });

    await provider.dealFavoriteResource(9, 170001, true, 'csrf');
    await provider.dealFavoriteResource(9, 170001, false, 'csrf');

    expect(calls[0]).toEqual({
      path: '/x/v3/fav/resource/deal',
      form: {
        rid: '170001',
        type: '2',
        csrf: 'csrf',
        platform: 'web',
        add_media_ids: '9',
      },
    });
    expect(calls[1]?.form.del_media_ids).toBe('9');
  });

  it('rejects favorite mutations without a form client or valid arguments', async () => {
    const readOnly = new BilibiliProvider({ http: fakeClient().client });
    await expect(readOnly.dealFavoriteResource(9, 1, true, 'csrf')).rejects.toMatchObject({
      code: 'API_NOT_ALLOWED',
    });

    const calls: string[] = [];
    const writable = new BilibiliProvider({
      http: {
        getJson: () => Promise.resolve({ code: 0 }),
        postForm: (path) => {
          calls.push(path);
          return Promise.resolve({ code: 0 });
        },
      },
    });
    await expect(writable.dealFavoriteResource(0, 1, true, 'csrf')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(writable.dealFavoriteResource(9, 0, true, 'csrf')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(writable.dealFavoriteResource(9, 1, true, '')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(calls).toEqual([]);
  });

  it('reads favorite resource ids', async () => {
    const { client, calls } = fakeClient((path) =>
      path.includes('/ids')
        ? { code: 0, data: [1, { id: 2, bvid: 'BV2' }] }
        : { code: 0, data: {} },
    );
    const provider = new BilibiliProvider({ http: client });
    await expect(provider.favoriteResourceIds(9)).resolves.toEqual([
      { aid: 1 },
      { aid: 2, bvid: 'BV2' },
    ]);
    expect(calls.at(-1)?.options?.query).toEqual({ media_id: 9, platform: 'web' });
  });

  it('rejects an invalid favorite folder id', async () => {
    const provider = new BilibiliProvider({ http: fakeClient().client });
    await expect(provider.favoriteResourceIds(0)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('creates and deletes Bilibili favorite folders', async () => {    const calls: Array<{ path: string; form: Readonly<Record<string, string>> }> = [];
    const provider = new BilibiliProvider({
      http: {
        getJson: () => Promise.resolve({ code: 0 }),
        postForm: (path, form) => {
          calls.push({ path, form });
          return Promise.resolve({ code: 0, data: path.includes('add') ? { id: 99 } : {} });
        },
      },
    });

    await expect(provider.createFavoriteFolder(' Mix ', 'csrf')).resolves.toBe(99);
    await provider.deleteFavoriteFolder(99, 'csrf');

    expect(calls[0]).toEqual({
      path: '/x/v3/fav/folder/add',
      form: { title: 'Mix', privacy: '0', csrf: 'csrf', platform: 'web' },
    });
    expect(calls[1]).toEqual({
      path: '/x/v3/fav/folder/del',
      form: { media_ids: '99', csrf: 'csrf', platform: 'web' },
    });
  });

  it('validates favorite folder mutations', async () => {
    const readOnly = new BilibiliProvider({ http: fakeClient().client });
    await expect(readOnly.createFavoriteFolder('x', 'csrf')).rejects.toMatchObject({
      code: 'API_NOT_ALLOWED',
    });

    const writable = new BilibiliProvider({
      http: {
        getJson: () => Promise.resolve({ code: 0 }),
        postForm: () => Promise.resolve({ code: 0 }),
      },
    });
    await expect(writable.createFavoriteFolder('   ', 'csrf')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(writable.createFavoriteFolder('x', '')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(writable.deleteFavoriteFolder(0, 'csrf')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(writable.deleteFavoriteFolder(1, '')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('fetches comments and sub-replies', async () => {
    const { client, calls } = fakeClient((path) =>
      path.includes('/reply/wbi/main')
        ? {
            code: 0,
            data: {
              replies: [
                { rpid_str: '123', content: { message: 'hi' }, member: { uname: 'A' } },
              ],
              cursor: { is_end: false, next: 5, all_count: 30 },
            },
          }
        : {
            code: 0,
            data: {
              replies: [{ rpid_str: '9', content: { message: 'reply' } }],
              page: { count: 21, size: 20 },
            },
          },
    );
    const provider = new BilibiliProvider({ http: client });

    const page = await provider.fetchComments(170001);
    expect(page.items[0]?.content).toBe('hi');
    expect(page.cursor).toBe('5');
    expect(page.total).toBe(30);
    expect(calls.at(-1)?.path).toBe('/x/v2/reply/wbi/main');
    expect(calls.at(-1)?.options?.requiresWbi).toBe(true);

    const replies = await provider.fetchReplies(170001, '123', 1);
    expect(replies.items[0]?.content).toBe('reply');
    expect(replies.hasMore).toBe(true);
    expect(calls.at(-1)?.options?.query).toEqual({
      oid: 170001,
      type: 1,
      root: '123',
      pn: 1,
      ps: 20,
    });
  });

  it('validates comment arguments', async () => {
    const provider = new BilibiliProvider({ http: fakeClient().client });
    await expect(provider.fetchComments(0)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(provider.fetchReplies(1, '', 1)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(provider.fetchReplies(1, '2', 0)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('posts a comment', async () => {
    const calls: Array<{ path: string; form: Readonly<Record<string, string>> }> = [];
    const provider = new BilibiliProvider({
      http: {
        getJson: () => Promise.resolve({ code: 0 }),
        postForm: (path, form) => {
          calls.push({ path, form });
          return Promise.resolve({
            code: 0,
            data: {
              reply: { rpid_str: '5', content: { message: 'hi' }, member: { uname: 'A' } },
            },
          });
        },
      },
    });

    const posted = await provider.postComment(170001, '  hi  ', 'csrf');
    expect(posted?.rpid).toBe('5');
    expect(calls[0]).toEqual({
      path: '/x/v2/reply/add',
      form: { oid: '170001', type: '1', message: 'hi', csrf: 'csrf', plat: '1' },
    });
  });

  it('validates comment posts', async () => {
    const readOnly = new BilibiliProvider({ http: fakeClient().client });
    await expect(readOnly.postComment(1, 'hi', 'csrf')).rejects.toMatchObject({
      code: 'API_NOT_ALLOWED',
    });

    const writable = new BilibiliProvider({
      http: {
        getJson: () => Promise.resolve({ code: 0 }),
        postForm: () => Promise.resolve({ code: 0 }),
      },
    });
    await expect(writable.postComment(0, 'hi', 'csrf')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(writable.postComment(1, '   ', 'csrf')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(writable.postComment(1, 'hi', '')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('rejects subtitle URLs outside the Bilibili image hosts', async () => {    const provider = new BilibiliProvider({
      http: fakeClient().client,
      subtitleFetch: () => Promise.reject(new Error('must not fetch')),
    });
    const base = { id: 'x', language: 'zh', label: 'zh' };
    await expect(
      provider.fetchSubtitleLines({ ...base, url: 'https://evil.com/x.json' }),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_URL' });
    await expect(
      provider.fetchSubtitleLines({ ...base, url: 'http://aisubtitle.hdslb.com/x.json' }),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_URL' });
  });
});
