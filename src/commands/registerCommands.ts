import * as vscode from 'vscode';
import type { HostToWebviewMessage } from '../../shared/protocol';
import type { FavoritesService } from '../application/favoritesService';
import type { PlayerController } from '../application/playerController';
import type { QueueService } from '../application/queueService';
import type { SessionService } from '../application/sessionService';
import type { SleepTimer } from '../application/sleepTimer';
import { COMMANDS } from '../configuration/commandIds';
import { SETTINGS_SECTION } from '../configuration/settings';
import { isPlayerError } from '../domain/errors';
import type { Logger } from '../utils/logger';
import type { PlayerViewProvider } from '../webview/playerViewProvider';

export interface CommandServices {
  provider: PlayerViewProvider;
  togglePlayer(): Promise<void>;
  player: PlayerController;
  queue: QueueService;
  session: SessionService;
  favorites: FavoritesService;
  sleepTimer: SleepTimer;
  logger: Logger;
  addTrack(input: string, playNow: boolean): Promise<void>;
  runSearch(query: string, page: number, resultType: 'video' | 'user'): Promise<void>;
  syncFavorites(collectionId: string): Promise<void>;
  importPlaylist(): Promise<void>;
  favoriteToDefault(): Promise<void>;
  favoriteToBilibili(): Promise<void>;
  startQrLogin(): Promise<void>;
  promptSetCookie(): Promise<void>;
  post(message: HostToWebviewMessage): void;
  showDiagnostics(): void;
}

export function registerCommands(
  context: vscode.ExtensionContext,
  services: CommandServices,
): void {
  const register = (id: string, handler: () => unknown): void => {
    context.subscriptions.push(vscode.commands.registerCommand(id, handler));
  };

  const guard = (action: () => Promise<void>): (() => Promise<void>) => {
    return async () => {
      try {
        await action();
      } catch (error) {
        services.logger.error('command failed', error);
        const message = isPlayerError(error) ? error.message : '操作失败，请查看 Bilibili Music 输出。';
        void vscode.window.showErrorMessage(message);
      }
    };
  };

  register(COMMANDS.openPlayer, () => services.provider.reveal());
  register(COMMANDS.togglePlayer, () => services.togglePlayer());

  register(
    COMMANDS.addByUrl,
    guard(async () => {
      const input = await vscode.window.showInputBox({
        title: '添加 B 站视频',
        prompt: '粘贴视频链接、BV 号或 av 号',
        ignoreFocusOut: true,
      });
      if (!input) {
        return;
      }
      await services.provider.reveal();
      await services.addTrack(input, false);
    }),
  );

  register(
    COMMANDS.addAndPlay,
    guard(async () => {
      const input = await vscode.window.showInputBox({
        title: '添加并播放',
        prompt: '粘贴视频链接、BV 号或 av 号',
        ignoreFocusOut: true,
      });
      if (!input) {
        return;
      }
      await services.provider.reveal();
      await services.addTrack(input, true);
    }),
  );

  register(
    COMMANDS.playPause,
    guard(async () => {
      await services.provider.reveal();
      const view = services.player.view;
      if (!view.queue.currentItem) {
        void vscode.window.showInformationMessage('队列为空，请先添加歌曲。');
        return;
      }
      if (view.status === 'idle' || view.status === 'ended' || view.status === 'error') {
        await services.player.playTrack();
        return;
      }
      await services.player.toggle();
    }),
  );

  register(
    COMMANDS.play,
    guard(async () => {
      await services.provider.reveal();
      const view = services.player.view;
      if (!view.queue.currentItem) {
        void vscode.window.showInformationMessage('队列为空，请先添加歌曲。');
        return;
      }
      if (view.status === 'paused') {
        await services.player.resume();
        return;
      }
      if (view.status !== 'playing') {
        await services.player.playTrack();
      }
    }),
  );

  register(COMMANDS.pause, () => {
    services.player.pause();
  });

  register(
    COMMANDS.next,
    guard(async () => {
      await services.provider.reveal();
      await services.player.next();
    }),
  );

  register(
    COMMANDS.previous,
    guard(async () => {
      await services.provider.reveal();
      await services.player.previous();
    }),
  );

  register(COMMANDS.clearQueue, () => {
    services.queue.clear();
    services.player.stop();
  });

  register(COMMANDS.setCookie, () => services.promptSetCookie());

  register(
    COMMANDS.testCookie,
    guard(async () => {
      const state = await services.session.initialize();
      services.post({ type: 'account/update', account: state.account });
      const message = state.account?.isLogin
        ? `已登录：${state.account.uname ?? ''}`
        : '当前未登录或 Cookie 已失效。';
      void vscode.window.showInformationMessage(message);
    }),
  );

  register(
    COMMANDS.clearCookie,
    guard(async () => {
      const state = await services.session.clearCookie();
      services.post({ type: 'account/update', account: state.account });
      services.post({ type: 'toast', message: '已清除 Cookie', level: 'info' });
    }),
  );

  register(COMMANDS.loginQr, () => services.startQrLogin());

  register(
    COMMANDS.logout,
    guard(async () => {
      await services.session.logout();
      services.post({ type: 'account/update', account: null });
      services.post({ type: 'toast', message: '已退出登录', level: 'info' });
    }),
  );

  register(
    COMMANDS.search,
    guard(async () => {
      const query = await vscode.window.showInputBox({
        title: '搜索 B 站',
        prompt: '输入关键词',
        ignoreFocusOut: true,
      });
      if (!query) {
        return;
      }
      await services.provider.reveal();
      await services.runSearch(query, 1, 'video');
    }),
  );

  register(
    COMMANDS.syncFavorites,
    guard(async () => {
      const collections = services.favorites.collections.filter(
        (collection) => collection.remoteMediaId !== undefined,
      );
      if (collections.length === 0) {
        void vscode.window.showInformationMessage('没有关联 B 站收藏夹的收藏夹。');
        return;
      }
      const picked = await vscode.window.showQuickPick(
        collections.map((collection) => ({
          label: collection.name,
          description: `${collection.items.length} 首`,
          id: collection.id,
        })),
        { title: '同步 B 站收藏夹' },
      );
      if (!picked) {
        return;
      }
      await services.syncFavorites(picked.id);
    }),
  );

  register(COMMANDS.importPlaylist, () => services.importPlaylist());
  register(COMMANDS.toggleFavorite, guard(() => services.favoriteToDefault()));
  register(
    COMMANDS.favoriteToBilibili,
    guard(() => services.favoriteToBilibili()),
  );

  register(
    COMMANDS.setSleepTimer,
    guard(async () => {
      const picked = await vscode.window.showQuickPick(
        ['15 分钟', '30 分钟', '60 分钟', '90 分钟', '取消定时'],
        { title: '睡眠定时' },
      );
      if (!picked) {
        return;
      }
      if (picked === '取消定时') {
        services.sleepTimer.cancel();
        return;
      }
      const minutes = Number.parseInt(picked, 10);
      services.sleepTimer.start(minutes, 'pause');
      void vscode.window.showInformationMessage(`将在 ${minutes} 分钟后暂停播放。`);
    }),
  );

  register(COMMANDS.openSettings, () =>
    vscode.commands.executeCommand('workbench.action.openSettings', SETTINGS_SECTION),
  );

  register(COMMANDS.diagnostics, () => services.showDiagnostics());
}
