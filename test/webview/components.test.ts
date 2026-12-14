// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { html } from 'htm/preact';
import type { PlayerCommand, QueueView, SearchView as SearchViewData } from '../../shared/protocol';
import { LibraryView } from '../../webview-ui/src/components/libraryView';
import { MiniPlayer } from '../../webview-ui/src/components/miniPlayer';
import { PlayerView } from '../../webview-ui/src/components/playerView';
import { PopularView } from '../../webview-ui/src/components/popularView';
import { QueuePanel } from '../../webview-ui/src/components/queuePanel';
import { RecentView } from '../../webview-ui/src/components/recentView';
import { SearchView } from '../../webview-ui/src/components/searchView';
import { SettingsView } from '../../webview-ui/src/components/settingsView';
import { TrackRow } from '../../webview-ui/src/components/common';
import { initialState, initialPlayback, emptyQueue, type WebviewState } from '../../webview-ui/src/store/state';

let container: HTMLDivElement | null = null;

function mount(vnode: ReturnType<typeof html>): HTMLDivElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  render(vnode, container);
  return container;
}

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
    container = null;
  }
});

function playerState(): WebviewState {
  return {
    ...initialState,
    queue: {
      items: [
        {
          id: 't1',
          title: 'Original Title',
          songTitle: 'Song Title',
          artist: 'Artist',
          author: 'UP',
          kind: 'music',
        },
      ],
      currentIndex: 0,
      currentItemId: 't1',
      mode: 'sequence',
    },
    playback: {
      ...initialPlayback,
      status: 'playing',
      durationSeconds: 200,
      positionSeconds: 10,
      volume: 0.5,
    },
    lyrics: { trackId: 't1', lines: ['[00:01]first', '[00:10]second'], offsetMs: 0 },
  };
}

describe('PlayerView', () => {
  it('renders the current track, lyrics and queue', async () => {
    const root = mount(
      html`<${PlayerView} state=${playerState()} send=${() => undefined} />`,
    );
    expect(root.textContent).toContain('Song Title');
    expect(root.textContent).toContain('Artist');
    expect(root.textContent).toContain('first');
    expect(root.querySelector('.bm-lyric-line.is-active')?.textContent).toContain('second');
    expect(root.querySelector('.bm-lyric-line.is-active')?.className).toContain('text-[15px]');
    expect(root.querySelector('button[aria-label="暂停"]')).not.toBeNull();

    root.querySelector<HTMLButtonElement>('button[aria-label="队列"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(root.querySelector('button[aria-label="从队列移除"]')).not.toBeNull();
  });

  it('sends playback and queue commands', async () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${PlayerView} state=${playerState()} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );

    root.querySelector<HTMLButtonElement>('button[aria-label="暂停"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="下一首"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="随机播放"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="循环模式"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="歌词延后 0.5 秒"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="收藏到默认 B 站收藏夹"]')?.click();

    root.querySelector<HTMLButtonElement>('button[aria-label="队列"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.querySelector<HTMLButtonElement>('button[aria-label="从队列移除"]')?.click();

    expect(commands).toEqual([
      { type: 'toggle' },
      { type: 'next' },
      { type: 'mode/toggleShuffle' },
      { type: 'mode/toggleRepeat' },
      { type: 'lyric/offset', deltaMs: 500 },
      { type: 'toggleFavorite', currentlyFavorite: false },
      { type: 'queue/remove', index: 0 },
    ]);
  });

  it('renders an empty state without a track', () => {
    const root = mount(
      html`<${PlayerView} state=${initialState} send=${() => undefined} />`,
    );
    expect(root.textContent).toContain('未在播放');
    expect(root.textContent).toContain('还没有歌曲');
  });

  it('resets the lyric offset with an icon button', () => {
    const commands: PlayerCommand[] = [];
    const state = playerState();
    state.lyrics = { trackId: 't1', lines: ['[00:01]a'], offsetMs: 500 };
    const root = mount(
      html`<${PlayerView}
        state=${state}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );
    root.querySelector<HTMLButtonElement>('button[aria-label="重置歌词偏移"]')?.click();
    expect(commands).toEqual([{ type: 'lyric/offset', deltaMs: -500 }]);
  });

  it('navigates between parts', async () => {
    const commands: PlayerCommand[] = [];
    const state = playerState();
    state.parts = {
      trackId: 't1',
      currentPage: 2,
      items: [
        { pageNumber: 1, cid: 10, title: 'Intro' },
        { pageNumber: 2, cid: 20, title: 'Main' },
        { pageNumber: 3, cid: 30, title: 'Outro' },
      ],
    };
    const root = mount(
      html`<${PlayerView}
        state=${state}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );

    root.querySelector<HTMLButtonElement>('button[aria-label="下一 P"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="上一 P"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="选择分 P"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.querySelectorAll<HTMLButtonElement>('.bm-part-row')[0]?.click();

    expect(commands).toEqual([
      { type: 'part/next' },
      { type: 'part/previous' },
      { type: 'part/select', pageNumber: 1 },
    ]);
  });

  it('filters the part list', async () => {
    const state = playerState();
    state.parts = {
      trackId: 't1',
      currentPage: 1,
      items: [
        { pageNumber: 1, cid: 10, title: 'Intro' },
        { pageNumber: 2, cid: 20, title: 'Main theme' },
      ],
    };
    const root = mount(
      html`<${PlayerView} state=${state} send=${() => undefined} />`,
    );

    root.querySelector<HTMLButtonElement>('button[title="选择分 P"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const input = root.querySelector<HTMLInputElement>('input[aria-label="搜索分 P"]');
    expect(input).not.toBeNull();
    if (input) {
      input.value = 'main';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 0));

    const rows = root.querySelectorAll('.bm-part-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain('Main theme');
  });

  it('shows the sleep timer countdown and cancels it from the player', async () => {
    const commands: PlayerCommand[] = [];
    const state = playerState();
    state.sleepTimer = { active: true, endsAt: Date.now() + 65_000, action: 'pause' };
    const root = mount(
      html`<${PlayerView}
        state=${state}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );
    expect(root.textContent).toMatch(/\d+:\d{2}/);

    root.querySelector<HTMLButtonElement>('button[title^="睡眠定时"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.querySelector<HTMLButtonElement>('button[title="取消定时"]')?.click();
    expect(commands).toEqual([{ type: 'sleepTimer/cancel' }]);
  });

  it('sets a custom sleep timer from the player', async () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${PlayerView} state=${playerState()} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );

    root.querySelector<HTMLButtonElement>('button[title="睡眠定时"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const input = root.querySelector<HTMLInputElement>(
      'input[aria-label="自定义睡眠定时（分钟）"]',
    );
    expect(input).not.toBeNull();
    if (input) {
      input.value = '25';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.querySelector<HTMLButtonElement>('button[title="设置"]')?.click();

    expect(commands).toEqual([{ type: 'sleepTimer', minutes: 25, action: 'pause' }]);
  });

  it('commits a seek only when the drag ends', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${PlayerView} state=${playerState()} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );
    const slider = root.querySelector<HTMLInputElement>('input[aria-label="播放进度"]');
    expect(slider).not.toBeNull();
    if (slider) {
      slider.value = '42';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      expect(commands).toEqual([]);
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    }
    expect(commands).toEqual([{ type: 'seek', seconds: 42 }]);
  });

  it('disables the progress slider for transcoded tracks', () => {
    const state = playerState();
    state.playback = { ...state.playback, canSeek: false };
    const root = mount(
      html`<${PlayerView} state=${state} send=${() => undefined} />`,
    );
    expect(root.textContent).toContain('暂不支持拖动进度');
    expect(
      root.querySelector<HTMLInputElement>('input[aria-label="播放进度"]')?.disabled,
    ).toBe(true);
  });
});

describe('SettingsView', () => {
  it('shows cache stats and sends cache commands', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${SettingsView}
        account=${null}
        auth=${null}
        cacheStats=${{ sizeBytes: 1024, limitBytes: 2048, count: 2 }}
        settingsInfo=${null}
        send=${(command: PlayerCommand) => commands.push(command)}
        onCloseAuth=${() => undefined}
      />`,
    );

    expect(root.textContent).toContain('1 KB / 2 KB');
    root.querySelector<HTMLButtonElement>('button[aria-label="刷新缓存信息"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="清理"]')?.click();
    expect(commands).toEqual([{ type: 'cache/refresh' }, { type: 'cache/clear' }]);
  });

  it('changes quality and refreshes FFmpeg status', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${SettingsView}
        account=${null}
        auth=${null}
        cacheStats=${null}
        settingsInfo=${{
          quality: 'hires',
          accentFromCover: true,
          statusBarControls: true,
          statusBarTrack: true,
          statusBarLyrics: false,
          preferWasmFfmpeg: true,
          favoriteFolderId: 0,
          locale: 'zh-CN',
          localeSetting: 'auto',
          colorTheme: 'auto',
          ffmpeg: { available: false },
        }}
        send=${(command: PlayerCommand) => commands.push(command)}
        onCloseAuth=${() => undefined}
      />`,
    );

    expect(root.textContent).toContain('未找到，部分音轨无法播放');
    const select = root.querySelector<HTMLSelectElement>('select[aria-label="默认音质"]');
    expect(select).not.toBeNull();
    if (select) {
      select.value = 'k192';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    root.querySelector<HTMLButtonElement>('button[aria-label="重新检测 FFmpeg"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="配置"]')?.click();
    root.querySelector<HTMLInputElement>('input[aria-label="封面取色"]')?.click();
    root.querySelector<HTMLInputElement>('input[aria-label="状态栏播放控制"]')?.click();
    root.querySelector<HTMLInputElement>('input[aria-label="状态栏曲目信息"]')?.click();
    root.querySelector<HTMLInputElement>('input[aria-label="状态栏歌词"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="樱花"]')?.click();
    root.querySelector<HTMLInputElement>('input[aria-label="优先使用 FFmpeg WASM"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="选择"]')?.click();
    const locale = root.querySelector<HTMLSelectElement>('select[aria-label="界面语言"]');
    expect(locale).not.toBeNull();
    if (locale) {
      locale.value = 'ja';
      locale.dispatchEvent(new Event('change', { bubbles: true }));
    }

    expect(commands).toEqual([
      { type: 'settings/setQuality', value: 'k192' },
      { type: 'settings/refresh' },
      { type: 'openSettings' },
      { type: 'settings/setAccent', value: false },
      { type: 'settings/setStatusBarControls', value: false },
      { type: 'settings/setStatusBarTrack', value: false },
      { type: 'settings/setStatusBarLyrics', value: true },
      { type: 'settings/setTheme', value: 'sakura' },
      { type: 'settings/setWasmFfmpeg', value: false },
      { type: 'favorite/selectTarget' },
      { type: 'settings/setLocale', value: 'ja' },
    ]);
  });

});

function dragEvent(type: string, clientY = 0): DragEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
  Object.defineProperty(event, 'clientY', { value: clientY });
  Object.defineProperty(event, 'dataTransfer', {
    value: { effectAllowed: '', dropEffect: '', setData: () => undefined },
  });
  return event;
}

describe('QueuePanel', () => {
  it('reorders with drag and drop', async () => {
    const moves: Array<[number, number]> = [];
    const queue: QueueView = {
      items: [
        { id: 'a', title: 'A', author: 'UP', kind: 'music' },
        { id: 'b', title: 'B', author: 'UP', kind: 'music' },
        { id: 'c', title: 'C', author: 'UP', kind: 'music' },
      ],
      currentIndex: 0,
      currentItemId: 'a',
      mode: 'sequence',
    };
    const root = mount(
      html`<${QueuePanel}
        queue=${queue}
        onPlay=${() => undefined}
        onRemove=${() => undefined}
        onMove=${(from: number, to: number) => moves.push([from, to])}
        onClear=${() => undefined}
      />`,
    );

    const rows = root.querySelectorAll<HTMLElement>('[data-queue-index]');
    expect(rows).toHaveLength(3);
    rows[0]?.dispatchEvent(dragEvent('dragstart'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    rows[1]?.dispatchEvent(dragEvent('dragover'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    rows[1]?.dispatchEvent(dragEvent('drop'));
    rows[0]?.dispatchEvent(dragEvent('dragend'));

    expect(moves).toEqual([[0, 1]]);
  });
});

describe('PopularView', () => {
  const popular = {
    items: [
      { aid: 1, bvid: 'BV1', title: 'First song', author: 'UP', durationText: '1:00' },
      { aid: 2, bvid: 'BV2', title: 'Second song', author: 'Other', durationText: '2:00' },
    ],
  };

  it('renders the ranking and refreshes', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${PopularView} popular=${popular} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );
    expect(root.textContent).toContain('First song');
    expect(root.textContent).toContain('Second song');

    root.querySelector<HTMLButtonElement>('button[aria-label="刷新热门"]')?.click();
    expect(commands).toEqual([{ type: 'popular/refresh' }]);
  });

  it('requests data when empty', async () => {
    const commands: PlayerCommand[] = [];
    mount(
      html`<${PopularView} popular=${null} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(commands).toEqual([{ type: 'popular/refresh' }]);
  });

  it('plays a ranking item on double click', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${PopularView} popular=${popular} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );
    root
      .querySelector('.bm-track')
      ?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(commands).toEqual([
      { type: 'addAndPlay', value: 'https://www.bilibili.com/video/BV1' },
    ]);
  });
});

describe('RecentView', () => {
  it('replays a recent track with its page', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${RecentView}
        history=${[
          { itemId: 't1', title: 'Recent', author: 'UP', playedAt: Date.now(), bvid: 'BV1', page: 2, pageTitle: 'Main' },
          { itemId: 't2', title: 'No identity', author: 'UP', playedAt: 0 },
        ]}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );

    expect(root.textContent).toContain('最近播放');
    expect(root.textContent).toContain('P2 · Main');
    root.querySelector<HTMLButtonElement>('button[title="Recent"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="No identity"]')?.click();
    expect(commands).toEqual([
      { type: 'addByUrl', value: 'https://www.bilibili.com/video/BV1?p=2' },
    ]);
  });

  it('removes one entry or clears all', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${RecentView}
        history=${[
          { itemId: 't1', title: 'A', author: 'U', playedAt: 1 },
          { itemId: 't2', title: 'B', author: 'U', playedAt: 2 },
        ]}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );
    root.querySelector<HTMLButtonElement>('button[aria-label="删除记录"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="清空最近播放"]')?.click();
    expect(commands).toEqual([
      { type: 'history/remove', itemId: 't1' },
      { type: 'history/clear' },
    ]);
  });

  it('filters recent plays', () => {    const root = mount(
      html`<${RecentView}
        history=${[
          { itemId: 't1', title: 'Alpha', author: 'UP', playedAt: Date.now() },
          { itemId: 't2', title: 'Beta', author: 'Other', playedAt: 0 },
        ]}
        send=${() => undefined}
      />`,
    );
    expect(root.textContent).toContain('Alpha');
    expect(root.textContent).toContain('Beta');
    expect(root.textContent).toMatch(/今天|昨天|\d{4}-\d{2}-\d{2}/);
  });
});

import { CommentsDialog } from '../../webview-ui/src/components/commentsDialog';

describe('CommentsDialog', () => {
  const comment = {
    rpid: '1',
    author: 'A',
    content: 'hello',
    likeCount: 3,
    replyCount: 2,
    createdAt: 1_700_000_000,
  };
  const reply = { ...comment, rpid: '11', content: 'nested' };

  it('loads more on scroll and opens replies', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${CommentsDialog}
        comments=${{ trackId: 't1', items: [comment], hasMore: true, loading: false, total: 5 }}
        replies=${{}}
        send=${(command: PlayerCommand) => commands.push(command)}
        onClose=${() => undefined}
      />`,
    );

    expect(root.textContent).toContain('hello');
    const scroller = root.querySelector<HTMLElement>('.bm-comments-scroll');
    expect(scroller).not.toBeNull();
    if (scroller) {
      Object.defineProperty(scroller, 'scrollHeight', { value: 1000, configurable: true });
      Object.defineProperty(scroller, 'clientHeight', { value: 400, configurable: true });
      Object.defineProperty(scroller, 'scrollTop', { value: 700, configurable: true });
      scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    }
    expect(commands).toEqual([{ type: 'comments/load' }]);

    const toggle = [...root.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('查看 2 条回复'),
    );
    toggle?.click();
    expect(commands).toContainEqual({ type: 'comments/replies', root: '1', page: 1 });
  });

  it('loads the next reply page', async () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${CommentsDialog}
        comments=${{ trackId: 't1', items: [comment], hasMore: false, loading: false }}
        replies=${{ '1': { root: '1', items: [reply], page: 1, hasMore: true, loading: false } }}
        send=${(command: PlayerCommand) => commands.push(command)}
        onClose=${() => undefined}
      />`,
    );

    const toggle = [...root.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('查看 2 条回复'),
    );
    toggle?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    const more = [...root.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('加载更多回复'),
    );
    expect(more).toBeTruthy();
    more?.click();
    expect(commands).toEqual([{ type: 'comments/replies', root: '1', page: 2 }]);
  });

  it('posts a comment from the composer', async () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${CommentsDialog}
        comments=${{ trackId: 't1', items: [], hasMore: false, loading: false }}
        replies=${{}}
        send=${(command: PlayerCommand) => commands.push(command)}
        onClose=${() => undefined}
      />`,
    );

    const textarea = root.querySelector<HTMLTextAreaElement>('textarea[aria-label="评论内容"]');
    expect(textarea).not.toBeNull();
    if (textarea) {
      textarea.value = '  nice  ';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    [...root.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('发送'))
      ?.click();

    expect(commands).toEqual([{ type: 'comments/post', message: 'nice' }]);
  });
});

describe('MiniPlayer', () => {
  const track = {
    id: 't1',
    title: 'Song',
    author: 'UP',
    kind: 'music' as const,
    coverUrl: 'https://i0.hdslb.com/a.jpg',
  };
  const playback = {
    status: 'playing' as const,
    positionSeconds: 10,
    durationSeconds: 100,
    volume: 0.7,
    muted: false,
    speed: 1,
  };

  it('opens the player and sends transport commands', () => {
    const commands: PlayerCommand[] = [];
    let opened = 0;
    const root = mount(
      html`<${MiniPlayer}
        track=${track}
        playback=${playback}
        onOpen=${() => {
          opened += 1;
        }}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );

    expect(root.textContent).toContain('Song');
    expect(root.querySelector('progress')).not.toBeNull();

    root.querySelector<HTMLButtonElement>('button[title="打开播放页"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="暂停"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="下一首"]')?.click();

    expect(opened).toBe(1);
    expect(commands).toEqual([{ type: 'toggle' }, { type: 'next' }]);
  });
});

describe('LibraryView', () => {
  it('opens a collection and manages its items', () => {
    const commands: PlayerCommand[] = [];
    const detail = {
      collectionId: 'f1',
      name: 'Favorites',
      items: [{ id: 't1', title: 'Song', author: 'UP', kind: 'music' as const }],
    };
    const root = mount(
      html`<${LibraryView}
        library=${{ collections: [{ id: 'f1', name: 'Favorites', kind: 'music', count: 1 }] }}
        detail=${detail}
        filter=""
        onFilterChange=${() => undefined}
        importState=${null}
        syncState=${null}
        onDismissImport=${() => undefined}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );

    root.querySelector<HTMLButtonElement>('button[aria-label="收起歌曲"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="收藏当前"]')?.click();
    root.querySelector<HTMLButtonElement>('button[title="Song"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="从队列移除"]')?.click();

    expect(commands).toEqual([
      { type: 'library/close' },
      { type: 'favoriteToBilibili' },
      { type: 'library/play', collectionId: 'f1', index: 0 },
      { type: 'library/removeItem', collectionId: 'f1', itemId: 't1' },
    ]);
  });

  it('filters collections', () => {
    const root = mount(
      html`<${LibraryView}
        library=${{
          collections: [
            { id: 'f1', name: 'Lo-fi', kind: 'music', count: 2 },
            { id: 'f2', name: 'Rock', kind: 'music', count: 1 },
          ],
          history: [{ itemId: 'h1', title: 'Jazz song', author: 'UP', playedAt: 1 }],
        }}
        detail=${null}
        filter="rock"
        onFilterChange=${() => undefined}
        importState=${null}
        syncState=${null}
        onDismissImport=${() => undefined}
        send=${() => undefined}
      />`,
    );
    expect(root.textContent).toContain('Rock');
    expect(root.textContent).not.toContain('Lo-fi');
    expect(root.textContent).not.toContain('Jazz song');
  });

  it('filters collection items', () => {
    const root = mount(
      html`<${LibraryView}
        library=${{ collections: [] }}
        detail=${{
          collectionId: 'f1',
          name: 'Mix',
          items: [
            { id: 't1', title: 'Rain', author: 'UP', kind: 'music' as const },
            { id: 't2', title: 'Rock anthem', author: 'UP', kind: 'music' as const },
          ],
        }}
        filter="rain"
        onFilterChange=${() => undefined}
        importState=${null}
        syncState=${null}
        onDismissImport=${() => undefined}
        send=${() => undefined}
      />`,
    );
    expect(root.textContent).toContain('Rain');
    expect(root.textContent).not.toContain('Rock anthem');
  });

  it('reports filter changes', () => {
    const values: string[] = [];
    const root = mount(
      html`<${LibraryView}
        library=${{ collections: [] }}
        detail=${null}
        filter=""
        onFilterChange=${(value: string) => values.push(value)}
        importState=${null}
        syncState=${null}
        onDismissImport=${() => undefined}
        send=${() => undefined}
      />`,
    );
    const input = root.querySelector<HTMLInputElement>('input[aria-label="过滤收藏"]');
    expect(input).not.toBeNull();
    if (input) {
      input.value = 'rock';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(values).toEqual(['rock']);
  });

  it('shows import progress and sends cancel', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${LibraryView}
        library=${{ collections: [] }}
        detail=${null}
        filter=""
        importState=${{ status: 'running', processed: 2, total: 10, matched: 1 }}
        syncState=${null}
        onFilterChange=${() => undefined}
        onDismissImport=${() => undefined}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );
    expect(root.textContent).toContain('正在导入 2/10');
    expect(root.querySelector('progress')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('button[aria-label="取消导入"]')?.click();
    expect(commands).toEqual([{ type: 'import/cancel' }]);
  });

  it('dismisses a finished import summary', () => {
    let dismissed = 0;
    const root = mount(
      html`<${LibraryView}
        library=${{ collections: [] }}
        detail=${null}
        filter=""
        importState=${{ status: 'done', processed: 10, total: 10, matched: 8, collectionName: 'F' }}
        syncState=${null}
        onFilterChange=${() => undefined}
        onDismissImport=${() => {
          dismissed += 1;
        }}
        send=${() => undefined}
      />`,
    );
    expect(root.textContent).toContain('导入完成：8/10');
    root.querySelector<HTMLButtonElement>('button[aria-label="关闭导入状态"]')?.click();
    expect(dismissed).toBe(1);
  });

  it('shows remote sync status and disables the sync button', () => {
    const root = mount(
      html`<${LibraryView}
        library=${{
          collections: [
            { id: 'f1', name: 'F', kind: 'music', count: 2, remoteMediaId: 9 },
          ],
        }}
        detail=${null}
        filter=""
        importState=${null}
        syncState=${{ collectionId: 'f1', status: 'syncing' }}
        onFilterChange=${() => undefined}
        onDismissImport=${() => undefined}
        send=${() => undefined}
      />`,
    );
    expect(root.textContent).toContain('同步中…');
    expect(
      root.querySelector<HTMLButtonElement>('button[aria-label="同步中…"]')?.disabled,
    ).toBe(true);
  });
});

describe('SearchView', () => {
  const search: SearchViewData = {
    query: '周杰伦',
    resultType: 'video',
    page: 1,
    hasMore: true,
    videos: [
      {
        aid: 1,
        bvid: 'BV1xx411c7mD',
        title: '稻香',
        author: 'UP',
        durationText: '03:00',
      },
    ],
  };

  it('adds a video to the queue and loads the next page', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${SearchView} search=${search} queue=${emptyQueue} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );

    root.querySelector<HTMLButtonElement>('button[aria-label="加入队列"]')?.click();
    root.querySelector<HTMLButtonElement>('.bm-load-more')?.click();

    expect(commands).toEqual([
      { type: 'addByUrl', value: 'https://www.bilibili.com/video/BV1xx411c7mD' },
      { type: 'search', query: '周杰伦', page: 2, resultType: 'video' },
    ]);
  });

  it('replays a search history keyword', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${SearchView}
        search=${{ ...search, query: '', videos: undefined, history: ['周杰伦', '稻香'] }}
        queue=${emptyQueue}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );

    expect(root.querySelectorAll('.bm-history .bm-chip')).toHaveLength(2);
    root.querySelector<HTMLButtonElement>('.bm-history .bm-chip')?.click();
    expect(commands).toEqual([
      { type: 'search', query: '周杰伦', page: 1, resultType: 'video' },
    ]);
  });

  it('deletes one history entry or clears all', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${SearchView}
        search=${{ ...search, query: '', videos: undefined, history: ['a', 'b'] }}
        queue=${emptyQueue}
        send=${(command: PlayerCommand) => commands.push(command)}
      />`,
    );

    root.querySelector<HTMLButtonElement>('button[aria-label="删除搜索记录 a"]')?.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="清空搜索历史"]')?.click();
    expect(commands).toEqual([
      { type: 'search/historyRemove', query: 'a' },
      { type: 'search/historyClear' },
    ]);
  });

  it('loads the next page when scrolled to the bottom', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${SearchView} search=${search} queue=${emptyQueue} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );
    const section = root.querySelector<HTMLElement>('.bm-search');
    expect(section).not.toBeNull();
    if (section) {
      Object.defineProperty(section, 'scrollHeight', { value: 1000, configurable: true });
      Object.defineProperty(section, 'clientHeight', { value: 400, configurable: true });
      Object.defineProperty(section, 'scrollTop', { value: 600, configurable: true });

      section.dispatchEvent(new Event('scroll', { bubbles: true }));
      section.dispatchEvent(new Event('scroll', { bubbles: true }));
    }

    expect(commands).toEqual([
      { type: 'search', query: '周杰伦', page: 2, resultType: 'video' },
    ]);
  });

  it('renders an index only when provided or active', () => {
    const root = mount(html`<div>
      <${TrackRow} title="No index" />
      <${TrackRow} title="With index" index=${2} />
      <${TrackRow} title="Active" active=${true} index=${5} />
    </div>`);
    const rows = root.querySelectorAll('.bm-track');
    expect(rows[0]?.querySelector('.bm-track-index')).toBeNull();
    expect(rows[1]?.querySelector('.bm-track-index')?.textContent).toContain('3');
    expect(rows[2]?.querySelector('.bm-track-index svg')).not.toBeNull();
  });

  it('adds and plays a video on double click', () => {
    const commands: PlayerCommand[] = [];
    const root = mount(
      html`<${SearchView} search=${search} queue=${emptyQueue} send=${(command: PlayerCommand) => commands.push(command)} />`,
    );
    const row = root.querySelector('.bm-track');
    expect(row).not.toBeNull();
    row?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    root
      .querySelector('button[aria-label="加入队列"]')
      ?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    expect(commands).toEqual([
      { type: 'addAndPlay', value: 'https://www.bilibili.com/video/BV1xx411c7mD' },
    ]);
  });

  it('renders an empty state', () => {
    const root = mount(
      html`<${SearchView} search=${null} queue=${emptyQueue} send=${() => undefined} />`,
    );
    expect(root.textContent).toContain('搜索 B 站内容');
  });
});
