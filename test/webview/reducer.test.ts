import { describe, expect, it } from 'vitest';
import { reducer } from '../../webview-ui/src/store/reducer';
import { initialState } from '../../webview-ui/src/store/state';
import type { HostToWebviewMessage, QueueView } from '../../shared/protocol';

const queue: QueueView = {
  items: [
    {
      id: 't1',
      title: 'Song',
      author: 'UP',
      kind: 'music',
    },
  ],
  currentIndex: 0,
  currentItemId: 't1',
  mode: 'sequence',
};

function apply(message: HostToWebviewMessage) {
  return reducer(initialState, { type: 'host/message', message });
}

describe('webview reducer', () => {
  it('starts on the player tab', () => {
    expect(initialState.tab).toBe('player');
  });

  it('applies a full snapshot', () => {
    const state = apply({
      type: 'state/snapshot',
      snapshot: {
        queue,
        playback: {
          status: 'playing',
          positionSeconds: 10,
          durationSeconds: 200,
          volume: 0.5,
          muted: false,
          speed: 1,
        },
        library: { collections: [{ id: 'f1', name: 'F', kind: 'music', count: 1 }] },
        lyrics: { trackId: 't1', lines: ['a'], offsetMs: 0 },
        account: { isLogin: true, uname: 'Alice' },
      },
    });
    expect(state.queue).toEqual(queue);
    expect(state.playback.status).toBe('playing');
    expect(state.library.collections).toHaveLength(1);
    expect(state.lyrics?.lines).toEqual(['a']);
    expect(state.account?.uname).toBe('Alice');
  });

  it('applies incremental updates', () => {
    let state = apply({ type: 'queue/update', queue });
    expect(state.queue).toEqual(queue);

    state = apply({
      type: 'playback/status',
      playback: {
        status: 'paused',
        positionSeconds: 5,
        durationSeconds: 100,
        volume: 1,
        muted: true,
        speed: 2,
      },
    });
    expect(state.playback.status).toBe('paused');

    state = apply({
      type: 'playback/session',
      session: { trackId: 't1', mediaUrl: 'http://127.0.0.1:1/media/x' },
    });
    expect(state.session?.trackId).toBe('t1');

    state = apply({ type: 'playback/stopped' });
    expect(state.session).toBeNull();
    expect(state.playback.status).toBe('idle');
  });

  it('handles lyrics, library, search, auth, account, error and toast', () => {
    let state = apply({ type: 'lyrics/update', lyrics: null });
    expect(state.lyrics).toBeNull();

    state = apply({ type: 'library/update', library: { collections: [] } });
    expect(state.library.collections).toEqual([]);

    state = apply({
      type: 'search/results',
      search: { query: 'q', resultType: 'video', page: 1, hasMore: false },
    });
    expect(state.search?.query).toBe('q');

    state = apply({
      type: 'auth/qr',
      qr: { svgDataUrl: 'data:image/svg+xml;base64,AA==', status: 'pending', message: 'wait' },
    });
    expect(state.auth?.status).toBe('pending');

    state = apply({
      type: 'auth/qr',
      qr: { svgDataUrl: 'data:image/svg+xml;base64,AA==', status: 'confirmed', message: 'ok' },
    });
    expect(state.auth).toBeNull();

    state = apply({ type: 'account/update', account: null });
    expect(state.account).toBeNull();

    state = apply({
      type: 'cache/stats',
      stats: { sizeBytes: 10, limitBytes: 100, count: 1 },
    });
    expect(state.cacheStats).toEqual({ sizeBytes: 10, limitBytes: 100, count: 1 });

    state = apply({
      type: 'library/detail',
      detail: { collectionId: 'f1', name: 'F', items: [] },
    });
    expect(state.libraryDetail?.collectionId).toBe('f1');

    state = apply({
      type: 'settings/state',
      settings: {
        quality: 'k192',
        accentFromCover: false,
        statusBarControls: true,
        statusBarTrack: false,
        statusBarLyrics: true,
        preferWasmFfmpeg: true,
        favoriteFolderId: 0,
        locale: 'zh-CN',
        localeSetting: 'auto',
        colorTheme: 'ocean',
        ffmpeg: { available: false },
      },
    });
    expect(state.settingsInfo).toEqual({
      quality: 'k192',
      accentFromCover: false,
      statusBarControls: true,
      statusBarTrack: false,
      statusBarLyrics: true,
        preferWasmFfmpeg: true,
        favoriteFolderId: 0,
        locale: 'zh-CN',
        localeSetting: 'auto',
      colorTheme: 'ocean',
      ffmpeg: { available: false },
    });
    expect(state.accentFromCover).toBe(false);

    state = apply({
      type: 'import/state',
      state: { status: 'running', processed: 1, total: 2, matched: 1 },
    });
    expect(state.importState?.status).toBe('running');
    state = reducer(state, { type: 'ui/dismissImport' });
    expect(state.importState).toBeNull();

    state = apply({
      type: 'library/syncState',
      state: { collectionId: 'f1', status: 'done', message: '新增 2 首' },
    });
    expect(state.librarySync).toEqual({
      collectionId: 'f1',
      status: 'done',
      message: '新增 2 首',
    });

    state = reducer(state, {
      type: 'host/message',
      message: {
        type: 'sleepTimer/state',
        state: { active: true, endsAt: 1234, action: 'pause' },
      },
    });
    expect(state.sleepTimer).toEqual({ active: true, endsAt: 1234, action: 'pause' });
    state = reducer(state, {
      type: 'host/message',
      message: { type: 'sleepTimer/state', state: { active: false } },
    });
    expect(state.sleepTimer).toBeNull();

    state = apply({ type: 'error', code: 'X', message: 'boom' });
    expect(state.error).toEqual({ code: 'X', message: 'boom' });

    state = apply({ type: 'toast', message: 'hi', level: 'warn' });
    expect(state.toast).toEqual({ message: 'hi', level: 'warn' });
  });

  it('tracks comments and replies', () => {
    const comment = {
      rpid: '1',
      author: 'A',
      content: 'hi',
      likeCount: 0,
      replyCount: 1,
      createdAt: 1,
    };
    let state = apply({
      type: 'comments/update',
      comments: { trackId: 't1', items: [comment], hasMore: true, loading: false },
    });
    expect(state.comments?.items).toHaveLength(1);

    state = reducer(state, {
      type: 'host/message',
      message: {
        type: 'comments/replies',
        replies: { root: '1', items: [comment], page: 1, hasMore: true, loading: false },
      },
    });
    expect(state.commentReplies['1']?.page).toBe(1);

    state = reducer(state, {
      type: 'host/message',
      message: { type: 'comments/postState', state: { sending: true } },
    });
    expect(state.commentPost).toEqual({ sending: true });

    state = reducer(state, { type: 'ui/closeComments' });
    expect(state.comments).toBeNull();
    expect(state.commentReplies).toEqual({});
  });

  it('closes comments when the track changes', () => {
    let state = apply({
      type: 'comments/update',
      comments: { trackId: 't1', items: [], hasMore: true, loading: false },
    });
    state = reducer(state, {
      type: 'host/message',
      message: {
        type: 'queue/update',
        queue: { items: [], currentIndex: null, currentItemId: 't2', mode: 'sequence' },
      },
    });
    expect(state.comments).toBeNull();
  });

  it('handles UI actions', () => {
    let state = reducer(initialState, { type: 'ui/tab', tab: 'search' });
    expect(state.tab).toBe('search');
    state = reducer(state, { type: 'ui/closeAuth' });
    expect(state.auth).toBeNull();
    state = reducer({ ...state, toast: { message: 'x', level: 'info' } }, { type: 'ui/dismissToast' });
    expect(state.toast).toBeNull();
    state = reducer({ ...state, error: { code: 'A', message: 'B' } }, { type: 'ui/clearError' });
    expect(state.error).toBeNull();
    state = reducer(state, { type: 'ui/libraryFilter', value: 'rock' });
    expect(state.libraryFilter).toBe('rock');
    state = reducer(state, { type: 'ui/wasmBusy', value: true });
    expect(state.wasmBusy).toBe(true);
  });

  it('appends later search pages and deduplicates', () => {
    let state = apply({
      type: 'search/results',
      search: {
        query: 'q',
        resultType: 'video',
        page: 1,
        hasMore: true,
        videos: [{ aid: 1, bvid: 'BV1', title: 'a', author: 'u', durationText: '1:00' }],
      },
    });
    state = reducer(state, {
      type: 'host/message',
      message: {
        type: 'search/results',
        search: {
          query: 'q',
          resultType: 'video',
          page: 2,
          hasMore: false,
          videos: [
            { aid: 1, bvid: 'BV1', title: 'a2', author: 'u', durationText: '1:00' },
            { aid: 2, bvid: 'BV2', title: 'b', author: 'u', durationText: '1:00' },
          ],
        },
      },
    });
    expect(state.search?.videos?.map((video) => video.bvid)).toEqual(['BV1', 'BV2']);
    expect(state.search?.videos?.[0]?.title).toBe('a2');
    expect(state.search?.page).toBe(2);
    expect(state.search?.hasMore).toBe(false);

    state = reducer(state, {
      type: 'host/message',
      message: {
        type: 'search/results',
        search: { query: 'other', resultType: 'video', page: 1, hasMore: false, videos: [] },
      },
    });
    expect(state.search?.query).toBe('other');
    expect(state.search?.videos).toEqual([]);
  });

  it('stores part lists', () => {
    const parts = { trackId: 't1', currentPage: 1, items: [{ pageNumber: 1, cid: 10, title: 'P1' }] };
    const state = apply({ type: 'parts/update', parts });
    expect(state.parts).toEqual(parts);
    expect(apply({ type: 'parts/update', parts: null }).parts).toBeNull();
  });

  it('stores popular results', () => {
    const popular = {
      items: [{ aid: 1, bvid: 'BV1', title: 't', author: 'u', durationText: '1:00' }],
    };
    expect(apply({ type: 'popular/results', popular }).popular).toEqual(popular);
  });

  it('updates search history without dropping results', () => {
    let state = apply({
      type: 'search/results',
      search: {
        query: 'q',
        resultType: 'video',
        page: 1,
        hasMore: false,
        videos: [{ aid: 1, bvid: 'BV1', title: 't', author: 'u', durationText: '1:00' }],
      },
    });
    state = reducer(state, {
      type: 'host/message',
      message: { type: 'search/history', history: ['q'] },
    });
    expect(state.search?.videos).toHaveLength(1);
    expect(state.search?.history).toEqual(['q']);

    const empty = apply({ type: 'search/history', history: ['x'] });
    expect(empty.search).toMatchObject({ query: '', history: ['x'] });
  });
});
