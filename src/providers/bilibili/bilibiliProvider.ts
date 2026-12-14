import type {
  AudioQualityPreference,
  AudioTrackDescriptor,
  CommentItem,
  CommentPage,
  MediaInput,
  SearchResultItem,
  SearchUserItem,
  SubtitleTrack,
  VideoMetadata,
  VideoPage,
} from '../../domain/models';
import type { MediaProvider, FavoriteFolder, SearchPage } from '../mediaProvider';
import type { BilibiliJsonClient, BilibiliRequestOptions } from './bilibiliHttpClient';
import { DEFAULT_USER_AGENT, type FetchLike } from './bilibiliHttpClient';
import {
  mapAudioTracks,
  mapFavoriteFolders,
  mapFavoriteItems,
  mapFavoriteResourceIds,
  mapRankingResults,
  mapSearchUserResults,
  mapSearchVideoResults,
  mapVideoMetadata,
  selectAudioTrack,
} from './bilibiliMappers';
import { asArray, asRecord, readInt, readString } from './bilibiliSchemas';
import { expandBilibiliShortLink } from './bilibiliShortLink';
import { mapMainComments, mapReplies, mapCommentItem } from './bilibiliComments';
import { mapSubtitleBody, mapSubtitleTracks } from './bilibiliSubtitles';
import { parseBilibiliInput } from './bilibiliUrlParser';
import { isHostAllowed } from '../../utils/urlPolicy';
import { PlayerError } from '../../domain/errors';

export interface BilibiliProviderHttp extends BilibiliJsonClient {
  postForm?(
    path: string,
    form: Readonly<Record<string, string>>,
    options?: BilibiliRequestOptions,
  ): Promise<Record<string, unknown>>;
}

export interface BilibiliProviderOptions {
  http: BilibiliProviderHttp;
  shortLinkFetch?: FetchLike;
  subtitleFetch?: FetchLike;
}

export class BilibiliProvider implements MediaProvider {
  readonly id = 'bilibili';
  private readonly http: BilibiliProviderHttp;
  private readonly shortLinkFetch: FetchLike | undefined;
  private readonly subtitleFetch: FetchLike;

  constructor(options: BilibiliProviderOptions) {
    this.http = options.http;
    this.shortLinkFetch = options.shortLinkFetch;
    this.subtitleFetch = options.subtitleFetch ?? fetch;
  }

  async resolveVideo(input: MediaInput, signal?: AbortSignal): Promise<VideoMetadata> {
    let resolved = input;
    if (input.kind === 'url') {
      const expanded = await expandBilibiliShortLink(input.value, this.shortLinkFetch, signal);
      resolved = parseBilibiliInput(expanded);
    }

    const query =
      resolved.kind === 'bvid'
        ? { bvid: resolved.value }
        : { aid: resolved.value };
    const json = await this.http.getJson('/x/web-interface/view', { query, signal });
    return mapVideoMetadata(json.data, resolved);
  }

  async resolveAudioTracks(
    video: VideoMetadata,
    page: VideoPage,
    preference: AudioQualityPreference,
    signal?: AbortSignal,
  ): Promise<AudioTrackDescriptor[]> {
    const json = await this.http.getJson('/x/player/wbi/playurl', {
      query: {
        ...(video.bvid ? { bvid: video.bvid } : { avid: String(video.aid) }),
        cid: page.cid,
        fnval: 4048,
        fnver: 0,
        qn: 80,
        fourk: 1,
      },
      requiresWbi: true,
      signal,
    });
    const tracks = mapAudioTracks(json.data);
    const selected = selectAudioTrack(tracks, preference);
    return [selected, ...tracks.filter((track) => track.id !== selected.id)];
  }

  async searchVideos(
    query: string,
    page: number,
    signal?: AbortSignal,
  ): Promise<SearchPage<SearchResultItem>> {
    const json = await this.http.getJson('/x/web-interface/wbi/search/type', {
      query: { search_type: 'video', keyword: query, page },
      requiresWbi: true,
      signal,
    });
    const data = asRecord(json.data);
    return {
      items: mapSearchVideoResults(data),
      page: (data && readInt(data, 'page')) ?? page,
      hasMore: hasMore(data),
    };
  }

  async searchUsers(
    query: string,
    page: number,
    signal?: AbortSignal,
  ): Promise<SearchPage<SearchUserItem>> {
    const json = await this.http.getJson('/x/web-interface/wbi/search/type', {
      query: { search_type: 'up', keyword: query, page, user_type: 0 },
      requiresWbi: true,
      signal,
    });
    const data = asRecord(json.data);
    return {
      items: mapSearchUserResults(data),
      page: (data && readInt(data, 'page')) ?? page,
      hasMore: hasMore(data),
    };
  }

  async suggest(term: string, signal?: AbortSignal): Promise<string[]> {
    const trimmed = term.trim();
    if (!trimmed) {
      return [];
    }
    const json = await this.http.getJson('/main/suggest', {
      baseUrl: 'https://s.search.bilibili.com',
      query: { term: trimmed },
      anonymous: true,
      signal,
    });
    const result = asRecord(json.result);
    const tags = result ? asArray(result.tag) : [];
    const seen = new Set<string>();
    const values: string[] = [];
    for (const raw of tags) {
      const tag = asRecord(raw);
      const value = tag ? readString(tag, 'value') : undefined;
      if (!value || seen.has(value)) {
        continue;
      }
      seen.add(value);
      values.push(value);
      if (values.length >= 10) {
        break;
      }
    }
    return values;
  }

  async musicRanking(signal?: AbortSignal): Promise<SearchResultItem[]> {
    const json = await this.http.getJson('/x/web-interface/ranking/v2', {
      query: { rid: 3, type: 'all' },
      signal,
    });
    return mapRankingResults(json.data);
  }

  async favoriteFolders(userMid: number, signal?: AbortSignal): Promise<FavoriteFolder[]> {
    const json = await this.http.getJson('/x/v3/fav/folder/created/list-all', {
      query: { up_mid: userMid },
      signal,
    });
    return mapFavoriteFolders(json.data);
  }

  async favoriteItems(
    mediaId: number,
    page: number,
    signal?: AbortSignal,
  ): Promise<SearchPage<SearchResultItem>> {
    const json = await this.http.getJson('/x/v3/fav/resource/list', {
      query: { media_id: mediaId, pn: page, ps: 20, platform: 'web' },
      signal,
    });
    const mapped = mapFavoriteItems(json.data);
    return { items: mapped.items, page, hasMore: mapped.hasMore };
  }

  /** Reads every video id in a favorite folder (used to toggle the heart). */
  async favoriteResourceIds(
    mediaId: number,
    signal?: AbortSignal,
  ): Promise<Array<{ aid: number; bvid?: string }>> {
    if (mediaId <= 0) {
      throw new PlayerError('INVALID_INPUT', '收藏夹 ID 无效。');
    }
    const json = await this.http.getJson('/x/v3/fav/resource/ids', {
      query: { media_id: mediaId, platform: 'web' },
      signal,
    });
    return mapFavoriteResourceIds(json.data);
  }

  async dealFavoriteResource(    mediaId: number,
    aid: number,
    add: boolean,
    csrfToken: string,
    signal?: AbortSignal,
  ): Promise<void> {
    if (mediaId <= 0 || aid <= 0 || !csrfToken) {
      throw new PlayerError('INVALID_INPUT', '收藏参数无效。');
    }
    if (!this.http.postForm) {
      throw new PlayerError('API_NOT_ALLOWED', '当前客户端不支持收藏操作。');
    }
    const postForm = this.http.postForm.bind(this.http);
    const form: Record<string, string> = {
      rid: String(aid),
      type: '2',
      csrf: csrfToken,
      platform: 'web',
      ...(add ? { add_media_ids: String(mediaId) } : { del_media_ids: String(mediaId) }),
    };
    await postForm('/x/v3/fav/resource/deal', form, { signal });
  }

  /** Creates a Bilibili favorite folder; returns its id when the API provides one. */
  async createFavoriteFolder(
    title: string,
    csrfToken: string,
    signal?: AbortSignal,
  ): Promise<number | undefined> {
    const trimmed = title.trim();
    if (!trimmed || trimmed.length > 40 || !csrfToken) {
      throw new PlayerError('INVALID_INPUT', '收藏夹名称无效。');
    }
    if (!this.http.postForm) {
      throw new PlayerError('API_NOT_ALLOWED', '当前客户端不支持收藏夹操作。');
    }
    const postForm = this.http.postForm.bind(this.http);
    const json = await postForm(
      '/x/v3/fav/folder/add',
      { title: trimmed, privacy: '0', csrf: csrfToken, platform: 'web' },
      { signal },
    );
    const data = json.data;
    if (typeof data === 'number') {
      return data;
    }
    const record = asRecord(data);
    return record ? readInt(record, 'id') : undefined;
  }

  async deleteFavoriteFolder(
    mediaId: number,
    csrfToken: string,
    signal?: AbortSignal,
  ): Promise<void> {
    if (mediaId <= 0 || !csrfToken) {
      throw new PlayerError('INVALID_INPUT', '收藏夹参数无效。');
    }
    if (!this.http.postForm) {
      throw new PlayerError('API_NOT_ALLOWED', '当前客户端不支持收藏夹操作。');
    }
    const postForm = this.http.postForm.bind(this.http);
    await postForm(
      '/x/v3/fav/folder/del',
      { media_ids: String(mediaId), csrf: csrfToken, platform: 'web' },
      { signal },
    );
  }

  /** Main comment list, newest/hot first, cursor paginated. */
  async fetchComments(
    aid: number,
    cursor?: string,
    signal?: AbortSignal,
  ): Promise<CommentPage> {
    if (aid <= 0) {
      throw new PlayerError('INVALID_INPUT', '缺少 AV 号，无法加载评论。');
    }
    const query: Record<string, string | number> = {
      oid: aid,
      type: 1,
      mode: 3,
      ps: 20,
      plat: 1,
    };
    if (cursor) {
      query.next = cursor;
    }
    const json = await this.http.getJson('/x/v2/reply/wbi/main', {
      query,
      requiresWbi: true,
      signal,
    });
    return mapMainComments(json.data);
  }

  /** Sub-comments of one root comment. */
  async fetchReplies(
    aid: number,
    root: string,
    page: number,
    signal?: AbortSignal,
  ): Promise<CommentPage> {
    if (aid <= 0 || !root || page <= 0) {
      throw new PlayerError('INVALID_INPUT', '评论参数无效。');
    }
    const json = await this.http.getJson('/x/v2/reply/reply', {
      query: { oid: aid, type: 1, root, pn: page, ps: 20 },
      signal,
    });
    return mapReplies(json.data, page);
  }

  /** Posts a top-level comment. Requires bili_jct. */
  async postComment(
    aid: number,
    message: string,
    csrfToken: string,
    signal?: AbortSignal,
  ): Promise<CommentItem | undefined> {
    const trimmed = message.trim();
    if (aid <= 0 || !trimmed || trimmed.length > 1000 || !csrfToken) {
      throw new PlayerError('INVALID_INPUT', '评论内容无效。');
    }
    if (!this.http.postForm) {
      throw new PlayerError('API_NOT_ALLOWED', '当前客户端不支持发布评论。');
    }
    const postForm = this.http.postForm.bind(this.http);
    const json = await postForm(
      '/x/v2/reply/add',
      {
        oid: String(aid),
        type: '1',
        message: trimmed,
        csrf: csrfToken,
        plat: '1',
      },
      { signal },
    );
    const data = asRecord(json.data);
    return data ? (mapCommentItem(data.reply) ?? undefined) : undefined;
  }

  async resolveSubtitles(    video: VideoMetadata,
    page: VideoPage,
    signal?: AbortSignal,
  ): Promise<SubtitleTrack[]> {
    const json = await this.http.getJson('/x/player/wbi/v2', {
      query: {
        ...(video.bvid ? { bvid: video.bvid } : { avid: String(video.aid) }),
        cid: page.cid,
      },
      requiresWbi: true,
      signal,
    });
    return mapSubtitleTracks(json.data);
  }

  async fetchSubtitleLines(track: SubtitleTrack, signal?: AbortSignal): Promise<string[]> {
    const url = parseSubtitleUrl(track.url);
    const response = await this.subtitleFetch(url.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': DEFAULT_USER_AGENT,
        Referer: 'https://www.bilibili.com/',
      },
      signal,
    });
    if (!response.ok) {
      throw new PlayerError('NETWORK_ERROR', '字幕下载失败。');
    }
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new PlayerError('NETWORK_ERROR', '字幕格式错误。', { cause: error });
    }
    return mapSubtitleBody(parsed);
  }
}

function parseSubtitleUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PlayerError('INVALID_INPUT', '字幕地址无效。');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !isHostAllowed(url.hostname, ['hdslb.com', 'bilibili.com'])
  ) {
    throw new PlayerError('UNSUPPORTED_URL', '字幕地址不在允许的域名内。');
  }
  return url;
}

function hasMore(data: Record<string, unknown> | null): boolean {
  if (!data) {
    return false;
  }
  const current = readInt(data, 'page') ?? 1;
  const total = readInt(data, 'numPages') ?? readInt(data, 'numResults');
  if (total !== undefined) {
    return current < total;
  }
  const pageSize = readInt(data, 'pagesize') ?? 20;
  const results = data.result;
  return Array.isArray(results) && results.length >= pageSize;
}
