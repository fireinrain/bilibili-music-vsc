import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  parseHostMessage,
  parseWebviewMessage,
} from '../../shared/protocol';

describe('parseWebviewMessage', () => {
  it('accepts a ready handshake with the current version', () => {
    expect(parseWebviewMessage({ type: 'webview/ready', version: PROTOCOL_VERSION })).toEqual({
      type: 'webview/ready',
      version: PROTOCOL_VERSION,
    });
    expect(parseWebviewMessage({ type: 'webview/ready', version: 99 })).toBeNull();
  });

  it('accepts valid commands', () => {
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'play', index: 2 } }),
    ).toEqual({ type: 'command', command: { type: 'play', index: 2 } });
    expect(parseWebviewMessage({ type: 'command', command: { type: 'toggle' } })).toEqual({
      type: 'command',
      command: { type: 'toggle' },
    });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'search', query: '周杰伦', page: 1, resultType: 'video' },
      }),
    ).toEqual({
      type: 'command',
      command: { type: 'search', query: '周杰伦', page: 1, resultType: 'video' },
    });
  });

  it('rejects malformed commands', () => {
    expect(parseWebviewMessage({ type: 'command', command: { type: 'unknown' } })).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'play', index: -1 } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'seek', seconds: Number.NaN } }),
    ).toBeNull();
    expect(parseWebviewMessage({ type: 'command', command: { type: 'mode' } })).toBeNull();
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'search', query: 'x', page: 1, resultType: 'bogus' },
      }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'addByUrl', value: '' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'lyric/offset', deltaMs: 500 } }),
    ).toEqual({ type: 'command', command: { type: 'lyric/offset', deltaMs: 500 } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'lyric/offset' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'cache/clear' } }),
    ).toEqual({ type: 'command', command: { type: 'cache/clear' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'library/open', collectionId: 'f1' },
      }),
    ).toEqual({ type: 'command', command: { type: 'library/open', collectionId: 'f1' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'library/removeItem', collectionId: 'f1', itemId: 't1' },
      }),
    ).not.toBeNull();
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'settings/setQuality', value: 'hires' },
      }),
    ).toEqual({ type: 'command', command: { type: 'settings/setQuality', value: 'hires' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'settings/setQuality', value: 'ultra' },
      }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'import/cancel' } }),
    ).toEqual({ type: 'command', command: { type: 'import/cancel' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'favoriteToBilibili' } }),
    ).toEqual({ type: 'command', command: { type: 'favoriteToBilibili' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'settings/setStatusBarControls', value: false },
      }),
    ).toEqual({
      type: 'command',
      command: { type: 'settings/setStatusBarControls', value: false },
    });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'settings/setTheme', value: 'sakura' },
      }),
    ).toEqual({ type: 'command', command: { type: 'settings/setTheme', value: 'sakura' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'settings/setTheme', value: 'neon' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'settings/setLocale', value: 'ja' } }),
    ).toEqual({ type: 'command', command: { type: 'settings/setLocale', value: 'ja' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'settings/setLocale', value: 'de' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'settings/setStatusBarControls', value: 'no' },
      }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'auth/cancel' } }),
    ).toEqual({ type: 'command', command: { type: 'auth/cancel' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'mode/toggleShuffle' } }),
    ).toEqual({ type: 'command', command: { type: 'mode/toggleShuffle' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'mode/toggleRepeat' } }),
    ).toEqual({ type: 'command', command: { type: 'mode/toggleRepeat' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'sleepTimer/cancel' } }),
    ).toEqual({ type: 'command', command: { type: 'sleepTimer/cancel' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'sleepTimer', minutes: 15, action: 'pause' },
      }),
    ).not.toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'part/next' } }),
    ).toEqual({ type: 'command', command: { type: 'part/next' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'part/select', pageNumber: 2 } }),
    ).toEqual({ type: 'command', command: { type: 'part/select', pageNumber: 2 } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'part/select' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'history/clear' } }),
    ).toEqual({ type: 'command', command: { type: 'history/clear' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'comments/load' } }),
    ).toEqual({ type: 'command', command: { type: 'comments/load' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'comments/replies', root: '1', page: 1 },
      }),
    ).toEqual({ type: 'command', command: { type: 'comments/replies', root: '1', page: 1 } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'comments/replies', root: '1' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'comments/post', message: 'hello' },
      }),
    ).toEqual({ type: 'command', command: { type: 'comments/post', message: 'hello' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'comments/post' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'history/remove', itemId: 't1' } }),
    ).toEqual({ type: 'command', command: { type: 'history/remove', itemId: 't1' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'favorite/selectTarget' } }),
    ).toEqual({ type: 'command', command: { type: 'favorite/selectTarget' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'toggleFavorite', currentlyFavorite: true },
      }),
    ).toEqual({
      type: 'command',
      command: { type: 'toggleFavorite', currentlyFavorite: true },
    });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'toggleFavorite' } }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'library/createRemote' } }),
    ).toEqual({ type: 'command', command: { type: 'library/createRemote' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'library/deleteRemote', collectionId: 'f1' },
      }),
    ).toEqual({ type: 'command', command: { type: 'library/deleteRemote', collectionId: 'f1' } });
    expect(
      parseWebviewMessage({
        type: 'command',
        command: { type: 'search/historyRemove', query: 'a' },
      }),
    ).toEqual({ type: 'command', command: { type: 'search/historyRemove', query: 'a' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'search/historyClear' } }),
    ).toEqual({ type: 'command', command: { type: 'search/historyClear' } });
    expect(
      parseWebviewMessage({ type: 'command', command: { type: 'search/historyRemove' } }),
    ).toBeNull();
  });

  it('accepts audio events and rejects bad numbers', () => {
    expect(parseWebviewMessage({ type: 'audio/ended', trackId: 't1' })).toEqual({
      type: 'audio/ended',
      trackId: 't1',
    });
    expect(
      parseWebviewMessage({
        type: 'audio/timeupdate',
        trackId: 't1',
        positionSeconds: 10,
        durationSeconds: 100,
      }),
    ).not.toBeNull();
    expect(
      parseWebviewMessage({ type: 'audio/error', trackId: 't1', code: 4, message: 'unsupported' }),
    ).toEqual({
      type: 'audio/error',
      trackId: 't1',
      code: 4,
      message: 'unsupported',
    });
    expect(parseWebviewMessage({ type: 'audio/wasmFallback', trackId: 't1' })).toEqual({
      type: 'audio/wasmFallback',
      trackId: 't1',
    });
    expect(parseWebviewMessage({ type: 'audio/wasmFallback' })).toBeNull();
    expect(
      parseWebviewMessage({ type: 'audio/state', trackId: 't1', playing: true }),
    ).toEqual({ type: 'audio/state', trackId: 't1', playing: true });
    expect(parseWebviewMessage({ type: 'audio/state', trackId: 't1' })).toBeNull();
    expect(
      parseWebviewMessage({ type: 'audio/seekable', trackId: 't1', seekable: false }),
    ).toEqual({ type: 'audio/seekable', trackId: 't1', seekable: false });
    expect(parseWebviewMessage({ type: 'audio/seekable', trackId: 't1' })).toBeNull();
    expect(
      parseWebviewMessage({
        type: 'audio/timeupdate',
        trackId: 't1',
        positionSeconds: -1,
        durationSeconds: 100,
      }),
    ).toBeNull();
    expect(
      parseWebviewMessage({ type: 'audio/volumechange', volume: 2, muted: false }),
    ).toBeNull();
  });

  it('ignores unknown message types', () => {
    expect(parseWebviewMessage({ type: 'host/whatever' })).toBeNull();
    expect(parseWebviewMessage(null)).toBeNull();
  });
});

describe('parseHostMessage', () => {
  it('accepts a snapshot envelope', () => {
    const message = {
      type: 'state/snapshot',
      snapshot: {
        queue: { items: [], currentIndex: null, currentItemId: null, mode: 'sequence' },
        playback: { status: 'idle' },
        library: { collections: [] },
        lyrics: null,
        account: null,
      },
    };
    expect(parseHostMessage(message)).toEqual(message);
  });

  it('rejects malformed snapshots and sessions', () => {
    expect(parseHostMessage({ type: 'state/snapshot', snapshot: { queue: {} } })).toBeNull();
    expect(parseHostMessage({ type: 'playback/session', session: { trackId: 't' } })).toBeNull();
    expect(
      parseHostMessage({
        type: 'playback/session',
        session: { trackId: 't', mediaUrl: 'http://127.0.0.1:1/media/x' },
      }),
    ).not.toBeNull();
  });

  it('parses simple messages', () => {
    expect(parseHostMessage({ type: 'playback/stopped' })).toEqual({ type: 'playback/stopped' });
    expect(parseHostMessage({ type: 'toast', message: 'hello', level: 'weird' })).toEqual({
      type: 'toast',
      message: 'hello',
      level: 'info',
    });
    expect(parseHostMessage({ type: 'error', code: 'X', message: 'y' })).toEqual({
      type: 'error',
      code: 'X',
      message: 'y',
    });

    const longQr = `data:image/svg+xml;base64,${'A'.repeat(6000)}`;
    expect(
      parseHostMessage({
        type: 'auth/qr',
        qr: { svgDataUrl: longQr, status: 'pending', message: 'wait' },
      }),
    ).toEqual({
      type: 'auth/qr',
      qr: { svgDataUrl: longQr, status: 'pending', message: 'wait' },
    });
    expect(
      parseHostMessage({
        type: 'auth/qr',
        qr: { svgDataUrl: 'https://evil.com/qr.svg', status: 'pending' },
      }),
    ).toBeNull();
    expect(
      parseHostMessage({
        type: 'auth/qr',
        qr: { svgDataUrl: longQr, status: 'unknown' },
      }),
    ).toBeNull();
    expect(
      parseHostMessage({
        type: 'cache/stats',
        stats: { sizeBytes: 1, limitBytes: 2, count: 3 },
      }),
    ).toEqual({ type: 'cache/stats', stats: { sizeBytes: 1, limitBytes: 2, count: 3 } });
    expect(parseHostMessage({ type: 'cache/stats', stats: { sizeBytes: '1' } })).toBeNull();

    expect(
      parseHostMessage({
        type: 'sleepTimer/state',
        state: { active: true, endsAt: 1000, action: 'pause' },
      }),
    ).toEqual({
      type: 'sleepTimer/state',
      state: { active: true, endsAt: 1000, action: 'pause' },
    });
    expect(parseHostMessage({ type: 'sleepTimer/state', state: { active: false } })).toEqual({
      type: 'sleepTimer/state',
      state: { active: false },
    });
    expect(
      parseHostMessage({ type: 'sleepTimer/state', state: { active: true, action: 'pause' } }),
    ).toBeNull();
    expect(
      parseHostMessage({
        type: 'sleepTimer/state',
        state: { active: true, endsAt: 1, action: 'explode' },
      }),
    ).toBeNull();

    const comment = {
      rpid: '123',
      author: 'A',
      content: 'hi',
      likeCount: 1,
      replyCount: 2,
      createdAt: 10,
    };
    expect(
      parseHostMessage({
        type: 'comments/update',
        comments: { trackId: 't1', items: [comment], hasMore: true, loading: false, cursor: '5', total: 10 },
      }),
    ).toEqual({
      type: 'comments/update',
      comments: { trackId: 't1', items: [comment], hasMore: true, loading: false, cursor: '5', total: 10 },
    });
    expect(
      parseHostMessage({ type: 'comments/update', comments: { trackId: '', items: [] } }),
    ).toBeNull();
    expect(
      parseHostMessage({
        type: 'comments/replies',
        replies: { root: '1', items: [comment], page: 1, hasMore: false, loading: false },
      }),
    ).toEqual({
      type: 'comments/replies',
      replies: { root: '1', items: [comment], page: 1, hasMore: false, loading: false },
    });
    expect(
      parseHostMessage({ type: 'comments/postState', state: { sending: true } }),
    ).toEqual({ type: 'comments/postState', state: { sending: true } });
    expect(parseHostMessage({ type: 'comments/postState', state: {} })).toBeNull();

    expect(
      parseHostMessage({
        type: 'library/detail',
        detail: { collectionId: 'f1', name: 'F', items: [] },
      }),
    ).not.toBeNull();
    expect(parseHostMessage({ type: 'library/detail', detail: null })).toEqual({
      type: 'library/detail',
      detail: null,
    });
    expect(
      parseHostMessage({
        type: 'parts/update',
        parts: {
          trackId: 't1',
          currentPage: 2,
          items: [{ pageNumber: 1, cid: 10, title: 'P1' }],
        },
      }),
    ).not.toBeNull();
    expect(parseHostMessage({ type: 'parts/update', parts: null })).toEqual({
      type: 'parts/update',
      parts: null,
    });
    expect(
      parseHostMessage({
        type: 'popular/results',
        popular: {
          items: [{ aid: 1, bvid: 'BV1', title: 't', author: 'u', durationText: '1:00' }],
          error: 'later',
        },
      }),
    ).toEqual({
      type: 'popular/results',
      popular: {
        items: [{ aid: 1, bvid: 'BV1', title: 't', author: 'u', durationText: '1:00' }],
        error: 'later',
      },
    });
    expect(parseHostMessage({ type: 'popular/results', popular: {} })).toBeNull();
    expect(parseHostMessage({ type: 'search/history', history: ['a', 'b'] })).toEqual({
      type: 'search/history',
      history: ['a', 'b'],
    });
    expect(parseHostMessage({ type: 'search/history', history: [1] })).toBeNull();
    expect(
      parseHostMessage({ type: 'library/detail', detail: { collectionId: '', items: [] } }),
    ).toBeNull();

    expect(
      parseHostMessage({
        type: 'settings/state',
        settings: {
          quality: 'auto',
          accentFromCover: true,
          statusBarControls: true,
          statusBarTrack: true,
          statusBarLyrics: false,
          preferWasmFfmpeg: true,
          favoriteFolderId: 0,
          locale: 'zh-CN',
          localeSetting: 'auto',
          colorTheme: 'auto',
          ffmpeg: { available: true, source: 'path' },
        },
      }),
    ).toEqual({
      type: 'settings/state',
      settings: {
        quality: 'auto',
        accentFromCover: true,
        statusBarControls: true,
        statusBarTrack: true,
        statusBarLyrics: false,
          preferWasmFfmpeg: true,
          favoriteFolderId: 0,
          locale: 'zh-CN',
          localeSetting: 'auto',
        colorTheme: 'auto',
        ffmpeg: { available: true, source: 'path' },
      },
    });
    expect(
      parseHostMessage({
        type: 'settings/state',
        settings: { quality: 'ultra', accentFromCover: true, ffmpeg: { available: true } },
      }),
    ).toBeNull();
    expect(
      parseHostMessage({
        type: 'settings/state',
        settings: { quality: 'auto', accentFromCover: true, ffmpeg: { available: true, source: 'remote' } },
      }),
    ).toBeNull();
    expect(
      parseHostMessage({
        type: 'settings/state',
        settings: { quality: 'auto', ffmpeg: { available: true } },
      }),
    ).toBeNull();

    expect(
      parseHostMessage({
        type: 'import/state',
        state: { status: 'running', processed: 1, total: 2, matched: 0 },
      }),
    ).toEqual({
      type: 'import/state',
      state: { status: 'running', processed: 1, total: 2, matched: 0 },
    });
    expect(
      parseHostMessage({
        type: 'import/state',
        state: { status: 'bogus', processed: 1, total: 2, matched: 0 },
      }),
    ).toBeNull();

    expect(
      parseHostMessage({
        type: 'library/syncState',
        state: { collectionId: 'f1', status: 'done', message: '新增 2 首' },
      }),
    ).toEqual({
      type: 'library/syncState',
      state: { collectionId: 'f1', status: 'done', message: '新增 2 首' },
    });
    expect(
      parseHostMessage({
        type: 'library/syncState',
        state: { collectionId: 'f1', status: 'unknown' },
      }),
    ).toBeNull();
  });

  it('rejects unknown types', () => {
    expect(parseHostMessage({ type: 'nope' })).toBeNull();
    expect(parseHostMessage('string')).toBeNull();
  });
});
