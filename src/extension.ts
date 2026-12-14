import { basename } from 'node:path';
import * as vscode from 'vscode';
import type { HostToWebviewMessage, PlayerCommand, SearchView, ColorThemeId } from '../shared/protocol';
import { resolveLocale, translate, type LocaleId, type ResolvedLocale } from '../shared/i18n';
import { activeLyricIndex, parseLrc } from '../shared/lyrics';
import { BilibiliAudioSourceResolver } from './application/audioSourceResolver';
import { FavoritesService, toPlayableItem } from './application/favoritesService';
import { PlayerController } from './application/playerController';
import { PlaybackOrchestrator, type PreparedPlayback } from './application/playbackOrchestrator';
import { PartNavigator } from './application/partNavigator';
import { QueueService } from './application/queueService';
import { SearchService } from './application/searchService';
import { SessionService } from './application/sessionService';
import { SleepTimer } from './application/sleepTimer';
import { SuggestScheduler } from './application/suggestScheduler';
import { LyricsService, toLyricsView } from './application/lyricsService';
import { buildImportQuery, matchImportTrack, parsePlaylistContent } from './application/playlistImport';
import { registerCommands } from './commands/registerCommands';
import { SETTINGS_SECTION, readSettings, type ExtensionSettings } from './configuration/settings';
import { PlayerError } from './domain/errors';
import { appendHistory, remoteOnlyCollections } from './domain/library';import type { PlayableItem, PlayHistoryEntry, VideoMetadata, CommentItem } from './domain/models';
import type { FavoriteFolder } from './providers/mediaProvider';
import { toggleRepeatMode, toggleShuffleMode } from './domain/models';import { buildCookieHeader } from './domain/session';
import { AudioGateway } from './playback/audioGateway';
import type { AudioSessionTranscode } from './playback/audioSession';
import { DiskMediaCache } from './playback/mediaCache';
import { findFfmpeg } from './playback/ffmpegResolver';
import { BilibiliAccountProvider } from './providers/bilibili/bilibiliAccount';
import { BilibiliHttpClient } from './providers/bilibili/bilibiliHttpClient';
import { PassportProvider } from './providers/bilibili/bilibiliPassport';
import { BilibiliProvider } from './providers/bilibili/bilibiliProvider';
import { parseBilibiliInput } from './providers/bilibili/bilibiliUrlParser';
import { classifySearchInput } from './providers/bilibili/bilibiliSearchInput';
import { formatDuration } from './domain/format';
import { PlayerStateRepository } from './storage/playerStateRepository';
import { SecretRepository } from './storage/secretRepository';
import { ResumePositionStore } from './storage/resumePositionStore';
import { PlayerStatusBar } from './statusbar/playerStatusBar';
import { Logger } from './utils/logger';
import { renderQrSvg } from './utils/qrCode';
import { PlayerViewProvider } from './webview/playerViewProvider';
import { CoverProxy } from './webview/coverProxy';
import {
  toLibraryView,
  toPlaybackStatusView,
  toQueueView,
  toSearchUserView,
  toSearchVideoView,
  toTrackView,
} from './webview/viewMappers';
import { WebviewAudioOutput } from './webview/webviewAudioOutput';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const output = vscode.window.createOutputChannel('Bilibili Music');
  const logger = new Logger(output);
  context.subscriptions.push(output);

  let settings: ExtensionSettings = readSettings(
    vscode.workspace.getConfiguration(SETTINGS_SECTION),
  );
  let resolvedLocale: ResolvedLocale = resolveLocale(
    settings.locale !== 'auto'
      ? settings.locale
      : (context.globalState.get<LocaleId | null>('bilibiliAudio.localeOverride', null) ??
          'auto'),
    vscode.env.language,
  );
  const t = (text: string, params?: Record<string, string | number>): string =>
    translate(resolvedLocale, text, params);
  const remoteUnsupported =
    Boolean(vscode.env.remoteName) || vscode.env.uiKind === vscode.UIKind.Web;
  let mediaCache: DiskMediaCache | null = null;
  let statusBar: PlayerStatusBar | null = null;
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(SETTINGS_SECTION)) {
        settings = readSettings(vscode.workspace.getConfiguration(SETTINGS_SECTION));
        resolvedLocale = resolveLocale(effectiveLocaleSetting(), vscode.env.language);
        void mediaCache?.setLimit(settings.cacheLimitMb * 1024 * 1024);
        statusBar?.applySettings({
          showTrack: settings.statusBarTrack,
          showControls: settings.statusBarControls,
          showLyrics: settings.statusBarLyrics,
        });
        updateStatusBarLyric();
      }
    }),
  );

  const repository = new PlayerStateRepository(
    {
      get: (key, defaultValue) => context.globalState.get(key, defaultValue),
      update: (key, value) => context.globalState.update(key, value),
    },
    { onError: (error) => logger.error('failed to persist player state', error) },
  );
  context.subscriptions.push({
    dispose: () => {
      void repository.dispose();
    },
  });

  // One-time cleanup of local-only favorites from older versions.
  const LOCAL_FAVORITES_PRUNED = 'bilibiliAudio.localFavoritesPruned';
  if (!context.globalState.get<boolean>(LOCAL_FAVORITES_PRUNED, false)) {
    const collections = repository.snapshot.favorites;
    const kept = remoteOnlyCollections(collections);
    if (kept.length !== collections.length) {
      repository.update((state) => ({ ...state, favorites: kept }));
    }
    void context.globalState.update(LOCAL_FAVORITES_PRUNED, true);
  }

  const cache = new DiskMediaCache({
    directory: vscode.Uri.joinPath(context.globalStorageUri, 'audio-cache').fsPath,
    limitBytes: settings.cacheLimitMb * 1024 * 1024,
  });
  await cache.initialize();
  mediaCache = cache;
  context.subscriptions.push({
    dispose: () => {
      void cache.dispose();
    },
  });

  const secrets = new SecretRepository({
    get: (key) => context.secrets.get(key),
    store: (key, value) => context.secrets.store(key, value),
    delete: (key) => context.secrets.delete(key),
  });

  const resumeStore = new ResumePositionStore(context.globalState);

  const http = new BilibiliHttpClient({
    cookieProvider: () => {
      const cached = secrets.cached;
      return cached ? buildCookieHeader(cached) : undefined;
    },
    timeoutMs: settings.requestTimeoutMs,
  });
  const account = new BilibiliAccountProvider(http);
  const passport = new PassportProvider({ http });
  const session = new SessionService({
    secrets,
    account,
    passport,
    onChange: (state) => {
      post({ type: 'account/update', account: state.account });
    },
  });

  const provider = new BilibiliProvider({ http });
  const gateway = new AudioGateway({
    logger: (message) => logger.warn(message),
    mediaCache: cache,
  });
  context.subscriptions.push({
    dispose: () => {
      void gateway.stop();
    },
  });

  let post: (message: HostToWebviewMessage) => void = () => undefined;
  let coverProxy: CoverProxy | null = null;
  const audioOutput = new WebviewAudioOutput((message) => post(message));

  const sourceResolver = new BilibiliAudioSourceResolver(provider);
  const orchestrator = new PlaybackOrchestrator({
    resolveSource: (item, signal) => sourceResolver.resolve(item, settings.defaultQuality, signal),
    openSession: async (source) => {
      if (remoteUnsupported) {
        throw new PlayerError(
          'GATEWAY_ERROR',
          '远程 / 网页环境暂不支持音频播放，请在本机桌面版 VS Code 中使用。',
        );
      }
      const useWasm =
        source.requiresTranscode && !preferSystemTranscode && settings.preferWasmFfmpeg;
      const startSeconds = source.startSeconds ?? 0;
      let transcode: AudioSessionTranscode | undefined;
      if (source.requiresTranscode && !useWasm) {
        const ffmpeg = findFfmpeg({ configuredPath: settings.ffmpegPath });
        if (!ffmpeg) {
          throw new PlayerError(
            'FFMPEG_NOT_FOUND',
            '需要 FFmpeg 播放该音轨，请安装 FFmpeg 或配置 bilibiliAudio.ffmpegPath。',
          );
        }
        transcode = {
          ffmpegPath: ffmpeg.path,
          ...(startSeconds > 0 ? { startSeconds } : {}),
        };
      }
      if (!gateway.isRunning) {
        await gateway.start();
      }
      const resource = gateway.registerMedia(
        { url: source.sourceUrl, backupUrls: source.backupUrls },
        {
          ...(transcode ? { transcode } : {}),
          ...(source.cacheKey ? { cacheKey: source.cacheKey } : {}),
          ...(source.mimeType ? { contentType: source.mimeType } : {}),
        },
      );
      const prepared: PreparedPlayback = {
        trackId: source.trackId,
        mediaUrl: resource.url,
        seekable: useWasm ? true : source.seekable,
        transcode: useWasm ? 'wasm' : transcode ? 'system' : 'none',
        ...(startSeconds > 0 ? { startSeconds } : {}),
        dispose: () => gateway.disposeSession(resource.token),
      };
      if (source.durationSeconds !== undefined) {
        prepared.durationSeconds = source.durationSeconds;
      }
      return prepared;
    },
    events: {
      onError: (error) => logger.warn(`playback error: ${error.code}`),
    },
  });
  context.subscriptions.push({ dispose: () => orchestrator.dispose() });

  const queue = new QueueService(repository, (view) => {
    post({ type: 'queue/update', queue: toQueueView(view, { mapCoverUrl: mapCoverUrl }) });
  });

  const partNavigator = new PartNavigator({
    resolveVideo: (item) =>
      provider.resolveVideo(
        item.bvid
          ? { kind: 'bvid', value: item.bvid }
          : { kind: 'avid', value: String(item.aid) },
      ),
    queue,
  });

  statusBar = new PlayerStatusBar();
  statusBar.applySettings({
    showTrack: settings.statusBarTrack,
    showControls: settings.statusBarControls,
    showLyrics: settings.statusBarLyrics,
  });
  context.subscriptions.push(statusBar);

  const lyricsService = new LyricsService({
    source: {
      resolveSubtitles: (item, signal) => {
        if (!item.cid) {
          return Promise.resolve([]);
        }
        const page = {
          pageNumber: item.page ?? 1,
          cid: item.cid,
          title: item.pageTitle ?? 'P1',
        };
        const video: VideoMetadata = {
          providerId: 'bilibili',
          aid: item.aid,
          bvid: item.bvid,
          title: item.title,
          uploaderName: item.author,
          pages: [page],
          canonicalUrl: item.canonicalUrl,
        };
        return provider.resolveSubtitles(video, page, signal);
      },
      fetchLines: (track, signal) => provider.fetchSubtitleLines(track, signal),
    },
  });
  let lyricsController: AbortController | null = null;
  let currentTrackId: string | null = null;
  let retriedTrackId: string | null = null;
  let preferSystemTranscode = false;
  let lastResumeSaveAt = 0;
  let favoriteFoldersCache: { at: number; folders: FavoriteFolder[] } | null = null;
  let favoriteIdsCache: { folderId: number; at: number; ids: Set<string> } | null = null;
  let favoriteFolderOverride: number | null =
    context.globalState.get<number>('bilibiliAudio.favoriteFolderId', 0) || null;
  let colorThemeOverride: ColorThemeId | null =
    context.globalState.get<ColorThemeId | null>('bilibiliAudio.colorThemeOverride', null);
  let localeOverride: LocaleId | null =
    context.globalState.get<LocaleId | null>('bilibiliAudio.localeOverride', null);
  let openCollectionId: string | null = null;

  function effectiveLocaleSetting(): LocaleId {
    return settings.locale !== 'auto' ? settings.locale : (localeOverride ?? 'auto');
  }

  interface CommentsSessionState {
    trackId: string;
    items: CommentItem[];
    cursor?: string;
    hasMore: boolean;
    loading: boolean;
    error?: string;
    total?: number;
  }
  let commentsState: CommentsSessionState | null = null;
  let commentsController: AbortController | null = null;
  const repliesState = new Map<
    string,
    { items: CommentItem[]; page: number; hasMore: boolean; loading: boolean; error?: string }
  >();
  context.subscriptions.push({
    dispose: () => lyricsController?.abort(),
  });

  const player = new PlayerController({
    queue,
    preparer: orchestrator,
    output: audioOutput,
    initial: {
      volume: repository.snapshot.volume,
      muted: repository.snapshot.muted,
      speed: repository.snapshot.speed,
    },
    preferences: {
      save: (volume, muted, speed) => {
        repository.update((state) => ({ ...state, volume, muted, speed }));
      },
    },
    onTrackStarted: (item) => {
      retriedTrackId = null;
      recordHistory(item);
    },
    onTrackCompleted: (itemId) => {
      resumeStore.clear(itemId);
    },
    resumePosition: (item) => resumeStore.get(item.id),
    onChange: (view) => {
      post({
        type: 'playback/status',
        playback: toPlaybackStatusView(
          view,
          view.queue.currentItem ? favorites.isFavorite(view.queue.currentItem) : false,
        ),
      });
      post({ type: 'queue/update', queue: toQueueView(view.queue, { mapCoverUrl: mapCoverUrl }) });
      statusBar?.update(view);

      const current = view.queue.currentItem;
      if (!current) {
        currentTrackId = null;
        lyricsController?.abort();
        post({ type: 'lyrics/update', lyrics: null });
        post({ type: 'parts/update', parts: null });
        updateStatusBarLyric();
      } else if (current.id !== currentTrackId) {
        currentTrackId = current.id;
        void loadLyrics(current);
        void postParts(current);
        void refreshFavoriteBadge();
      }
    },
  });

  const favorites = new FavoritesService({
    source: repository,
    onChange: (collections) => {
      post({
        type: 'library/update',
        library: toLibraryView(collections, repository.snapshot.history),
      });
    },
  });

  const searchService = new SearchService({
    provider: {
      searchVideos: (query, page, signal) => provider.searchVideos(query, page, signal),
      searchUsers: (query, page, signal) => provider.searchUsers(query, page, signal),
      suggest: (term, signal) => provider.suggest(term, signal),
    },
    historyStore: {
      load: () => context.globalState.get<string[]>('bilibiliAudio.searchHistory', []),
      save: (items) =>
        Promise.resolve(
          context.globalState.update('bilibiliAudio.searchHistory', [...items]),
        ),
    },
  });
  context.subscriptions.push({ dispose: () => searchService.dispose() });

  const suggestScheduler = new SuggestScheduler({
    request: (term, signal) => searchService.suggest(term, signal),
    onResult: (term, suggestions) => {
      post({
        type: 'search/results',
        search: {
          query: term,
          resultType: 'video',
          page: 1,
          hasMore: false,
          suggestions,
          history: [...searchService.history],
        },
      });
    },
    onError: (error) => logger.error('suggest failed', error),
  });
  context.subscriptions.push({ dispose: () => suggestScheduler.cancel() });

  const sleepTimer = new SleepTimer((action) => {
    if (action === 'pause') {
      player.pause();
    } else {
      player.stop();
    }
    post({ type: 'toast', message: '睡眠定时已触发', level: 'info' });
    postSleepTimerState();
  });
  context.subscriptions.push({ dispose: () => sleepTimer.cancel() });

  let qrController: AbortController | null = null;
  let importController: AbortController | null = null;
  context.subscriptions.push({
    dispose: () => {
      qrController?.abort();
      importController?.abort();
    },
  });

  function mapCoverUrl(url: string | undefined): string | undefined {
    return coverProxy ? coverProxy.resolve(url) : url;
  }

  function recordHistory(item: PlayableItem): void {
    const entry: PlayHistoryEntry = {
      itemId: item.id,
      title: item.title,
      author: item.author,
      playedAt: Date.now(),
      completed: false,
    };
    if (item.artist) {
      entry.artist = item.artist;
    }
    if (item.bvid) {
      entry.bvid = item.bvid;
    }
    if (item.aid > 0) {
      entry.aid = item.aid;
    }
    if (item.page !== undefined) {
      entry.page = item.page;
    }
    if (item.pageTitle) {
      entry.pageTitle = item.pageTitle;
    }
    if (item.coverUrl) {
      entry.coverUrl = item.coverUrl;
    }

    repository.update((state) => ({
      ...state,
      history: appendHistory(state.history, entry, settings.maxHistoryItems),
    }));
    post({
      type: 'library/update',
      library: toLibraryView(favorites.collections, repository.snapshot.history),
    });
  }

  function postComments(): void {
    const state = commentsState;
    if (!state) {
      return;
    }
    post({
      type: 'comments/update',
      comments: {
        trackId: state.trackId,
        items: state.items,
        hasMore: state.hasMore,
        loading: state.loading,
        ...(state.cursor ? { cursor: state.cursor } : {}),
        ...(state.total !== undefined ? { total: state.total } : {}),
        ...(state.error ? { error: state.error } : {}),
      },
    });
  }

  async function loadComments(): Promise<void> {
    const current = queue.view.currentItem;
    if (!current) {
      post({ type: 'toast', message: t('当前没有播放条目'), level: 'warn' });
      return;
    }
    if (!commentsState || commentsState.trackId !== current.id) {
      commentsState = { trackId: current.id, items: [], hasMore: true, loading: false };
      repliesState.clear();
    }
    if (commentsState.loading || !commentsState.hasMore) {
      // Re-open the dialog with the cached list instead of doing nothing.
      postComments();
      return;
    }

    commentsState.loading = true;
    commentsState.error = undefined;
    postComments();

    commentsController?.abort();
    const controller = new AbortController();
    commentsController = controller;
    try {
      const page = await provider.fetchComments(
        current.aid,
        commentsState.cursor,
        controller.signal,
      );
      if (controller.signal.aborted || commentsState.trackId !== current.id) {
        return;
      }
      const seen = new Set(commentsState.items.map((item) => item.rpid));
      for (const item of page.items) {
        if (!seen.has(item.rpid)) {
          seen.add(item.rpid);
          commentsState.items.push(item);
        }
      }
      commentsState.cursor = page.cursor;
      commentsState.hasMore = page.hasMore;
      if (page.total !== undefined) {
        commentsState.total = page.total;
      }
    } catch (error) {
      if (!controller.signal.aborted && commentsState) {
        commentsState.error = error instanceof PlayerError ? error.message : '评论加载失败';
      }
    } finally {
      if (commentsController === controller) {
        commentsController = null;
      }
      if (commentsState) {
        commentsState.loading = false;
        postComments();
      }
    }
  }

  function postReplies(root: string): void {
    const state = repliesState.get(root);
    if (!state) {
      return;
    }
    post({
      type: 'comments/replies',
      replies: {
        root,
        items: state.items,
        page: state.page,
        hasMore: state.hasMore,
        loading: state.loading,
        ...(state.error ? { error: state.error } : {}),
      },
    });
  }

  async function loadReplies(root: string, page: number): Promise<void> {
    const current = queue.view.currentItem;
    if (!current) {
      return;
    }
    const state = repliesState.get(root) ?? {
      items: [],
      page: 0,
      hasMore: true,
      loading: false,
    };
    if (state.loading) {
      repliesState.set(root, state);
      postReplies(root);
      return;
    }
    if (page <= state.page) {
      // The webview dropped its copy when the dialog closed; resend what we have.
      repliesState.set(root, state);
      postReplies(root);
      return;
    }

    state.loading = true;
    state.error = undefined;
    repliesState.set(root, state);
    postReplies(root);
    try {
      const result = await provider.fetchReplies(current.aid, root, page);
      const seen = new Set(state.items.map((item) => item.rpid));
      for (const item of result.items) {
        if (!seen.has(item.rpid)) {
          seen.add(item.rpid);
          state.items.push(item);
        }
      }
      state.page = page;
      state.hasMore = result.hasMore;
    } catch (error) {
      state.error = error instanceof PlayerError ? error.message : '回复加载失败';
    } finally {
      state.loading = false;
      repliesState.set(root, state);
      postReplies(root);
    }
  }

  function postSleepTimerState(): void {    post({
      type: 'sleepTimer/state',
      state: sleepTimer.active
        ? {
            active: true,
            endsAt: Date.now() + sleepTimer.remainingMs(),
            action: sleepTimer.currentAction ?? 'pause',
          }
        : { active: false },
    });
  }

  function effectiveColorTheme(configured: ColorThemeId): ColorThemeId {
    return configured !== 'auto' ? configured : (colorThemeOverride ?? 'auto');
  }

  function postSettingsState(themeOverride?: ColorThemeId): void {
    const current = readSettings(vscode.workspace.getConfiguration(SETTINGS_SECTION));
    const ffmpeg = findFfmpeg({ configuredPath: current.ffmpegPath });
    post({
      type: 'settings/state',
      settings: {
        quality: current.defaultQuality,
        accentFromCover: current.accentFromCover,
        statusBarControls: current.statusBarControls,
        statusBarTrack: current.statusBarTrack,
        statusBarLyrics: current.statusBarLyrics,
        colorTheme: themeOverride ?? effectiveColorTheme(current.colorTheme),
        preferWasmFfmpeg: current.preferWasmFfmpeg,
        favoriteFolderId: effectiveFavoriteFolderId(),
        locale: resolvedLocale,
        localeSetting: effectiveLocaleSetting(),
        ffmpeg: ffmpeg ? { available: true, source: ffmpeg.source } : { available: false },
      },
    });
  }

  function postCollectionDetail(collectionId: string): void {
    const collection = favorites.find(collectionId);
    if (!collection) {
      openCollectionId = null;
      post({ type: 'library/detail', detail: null });
      return;
    }
    openCollectionId = collectionId;
    post({
      type: 'library/detail',
      detail: {
        collectionId: collection.id,
        name: collection.name,
        items: [...collection.items]
          .sort((a, b) => b.addedAt - a.addedAt)
          .map((item) => toTrackView(item, { mapCoverUrl: mapCoverUrl })),
        isRemote: collection.remoteMediaId !== undefined,
      },
    });
  }

  async function favoriteToBilibili(): Promise<void> {
    const item = queue.view.currentItem;
    if (!item) {
      post({ type: 'toast', message: t('当前没有播放条目'), level: 'warn' });
      return;
    }
    if (item.aid <= 0) {
      post({ type: 'toast', message: '当前条目缺少 AV 号，无法收藏', level: 'warn' });
      return;
    }
    await session.initialize();
    const mid = session.state.account?.mid;
    if (!mid) {
      post({ type: 'toast', message: t('请先登录 B 站账号'), level: 'warn' });
      return;
    }
    const csrf = session.csrfToken;
    if (!csrf) {
      post({ type: 'toast', message: '当前登录缺少 bili_jct，无法修改收藏夹', level: 'warn' });
      return;
    }

    const folders = await provider.favoriteFolders(mid);
    if (folders.length === 0) {
      post({ type: 'toast', message: '没有可用的 B 站收藏夹', level: 'warn' });
      return;
    }
    const folder = await vscode.window.showQuickPick(
      folders.map((entry) => ({
        label: entry.title,
        description: `${entry.itemCount} 首`,
        mediaId: entry.mediaId,
      })),
      { title: '选择 B 站收藏夹' },
    );
    if (!folder) {
      return;
    }
    const action = await vscode.window.showQuickPick(
      [
        { label: '添加到收藏夹', value: 'add' },
        { label: '从收藏夹移除', value: 'remove' },
      ],
      { title: '收藏操作' },
    );
    if (!action) {
      return;
    }

    await provider.dealFavoriteResource(
      folder.mediaId,
      item.aid,
      action.value === 'add',
      csrf,
    );
    post({
      type: 'toast',
      message: action.value === 'add' ? '已添加到 B 站收藏夹' : '已从 B 站收藏夹移除',
      level: 'info',
    });
  }

  function sendSnapshot(): void {
    const view = player.view;
    post({
      type: 'state/snapshot',
      snapshot: {
        queue: toQueueView(view.queue, { mapCoverUrl: mapCoverUrl }),
        playback: toPlaybackStatusView(
          view,
          view.queue.currentItem ? favorites.isFavorite(view.queue.currentItem) : false,
        ),
        library: toLibraryView(favorites.collections, repository.snapshot.history),
        lyrics: null,
        account: session.state.account,
        accentFromCover: settings.accentFromCover,
      },
    });
  }

  async function addTrack(input: string, playNow: boolean): Promise<void> {
    const parsed = parseBilibiliInput(input);
    const video = await provider.resolveVideo(parsed);
    const wantedPage = parsed.page ?? 1;
    const page = video.pages.find((entry) => entry.pageNumber === wantedPage) ?? video.pages[0];
    if (!page) {
      throw new PlayerError('VIDEO_UNAVAILABLE', '没有可播放的分 P。');
    }

    const item: PlayableItem = {
      id: `bvid:${video.bvid}:cid:${page.cid}`,
      aid: video.aid,
      bvid: video.bvid,
      cid: page.cid,
      page: page.pageNumber,
      pageTitle: page.title,
      title: video.title,
      author: video.uploaderName,
      kind: 'music',
      canonicalUrl: video.canonicalUrl,
      addedAt: Date.now(),
    };
    if (video.coverUrl) {
      item.coverUrl = video.coverUrl;
    }
    if (page.durationSeconds !== undefined) {
      item.durationSeconds = page.durationSeconds;
    }

    const existing = queue.view.items.findIndex((entry) => entry.id === item.id);
    if (existing >= 0) {
      if (playNow) {
        await player.playTrack(existing);
      }
      return;
    }
    const hadCurrent = queue.view.currentIndex !== null;
    queue.add(item, 'start');
    if (!hadCurrent) {
      queue.play(0);
    }
    post({ type: 'toast', message: t('已加入队列：{title}', { title: item.title }), level: 'info' });
    if (playNow) {
      await player.playTrack(0);
    }
  }

  async function loadPopular(): Promise<void> {
    try {
      const items = await provider.musicRanking();
      post({
        type: 'popular/results',
        popular: { items: items.map(toSearchVideoView) },
      });
    } catch (error) {
      post({
        type: 'popular/results',
        popular: {
          items: [],
          error: error instanceof PlayerError ? error.message : '热门加载失败',
        },
      });
    }
  }

  async function runSearch(
    query: string,
    page: number,
    resultType: 'video' | 'user',
  ): Promise<void> {
    if (resultType === 'video') {
      if (page === 1) {
        const classified = classifySearchInput(query);
        if (classified.kind === 'invalid') {
          post({
            type: 'search/results',
            search: {
              query,
              resultType: 'video',
              page: 1,
              hasMore: false,
              error: '无法识别的 B 站链接或 ID',
              history: [...searchService.history],
            },
          });
          return;
        }
        if (classified.kind === 'media') {
          await searchService.recordHistory(query);
          try {
            const video = await provider.resolveVideo(classified.media);
            const firstPage = video.pages[0];
            const durationSeconds = firstPage?.durationSeconds ?? video.durationSeconds;
            const view: SearchView = {
              query,
              resultType: 'video',
              page: 1,
              hasMore: false,
              videos: [
                {
                  aid: video.aid,
                  bvid: video.bvid,
                  title: video.title,
                  author: video.uploaderName,
                  ...(video.coverUrl ? { coverUrl: video.coverUrl } : {}),
                  durationText: formatDuration(durationSeconds),
                },
              ],
              history: [...searchService.history],
            };
            post({ type: 'search/results', search: view });
          } catch (error) {
            post({
              type: 'search/results',
              search: {
                query,
                resultType: 'video',
                page: 1,
                hasMore: false,
                error: error instanceof PlayerError ? error.message : '视频解析失败',
                history: [...searchService.history],
              },
            });
          }
          return;
        }
      }
      const result = await searchService.searchVideos(query, page);
      await searchService.recordHistory(query);
      const view = {
        query,
        resultType,
        page: result.page,
        hasMore: result.hasMore,
        videos: result.items.map(toSearchVideoView),
        history: [...searchService.history],
      } satisfies SearchView;
      post({ type: 'search/results', search: view });
    } else {
      const result = await searchService.searchUsers(query, page);
      await searchService.recordHistory(query);
      const view = {
        query,
        resultType,
        page: result.page,
        hasMore: result.hasMore,
        users: result.items.map(toSearchUserView),
        history: [...searchService.history],
      } satisfies SearchView;
      post({ type: 'search/results', search: view });
    }
  }

  async function promptSetCookie(): Promise<void> {
    const cookie = await vscode.window.showInputBox({
      title: '设置 Bilibili Cookie',
      prompt: '粘贴包含 SESSDATA、bili_jct、DedeUserID 的 Cookie',
      password: true,
      ignoreFocusOut: true,
    });
    if (!cookie) {
      return;
    }
    const state = await session.setCookie(cookie);
    post({ type: 'account/update', account: state.account });
    post({
      type: 'toast',
      message: state.account?.isLogin ? '登录成功' : 'Cookie 已保存',
      level: 'info',
    });
  }

  async function postParts(item: PlayableItem): Promise<void> {
    try {
      const pages = await partNavigator.listParts(item);
      post({
        type: 'parts/update',
        parts: {
          trackId: item.id,
          ...(item.cid !== undefined ? { currentCid: item.cid } : {}),
          ...(item.page !== undefined ? { currentPage: item.page } : {}),
          items: pages.slice(0, 200).map((page) => ({
            pageNumber: page.pageNumber,
            cid: page.cid,
            title: page.title,
            ...(page.durationSeconds !== undefined
              ? { durationSeconds: page.durationSeconds }
              : {}),
          })),
        },
      });
    } catch (error) {
      logger.error('failed to load parts', error);
    }
  }

  function updateStatusBarLyric(): void {
    if (!settings.statusBarLyrics) {
      statusBar?.updateLyrics(null);
      return;
    }
    const current = queue.view.currentItem;
    const record = current ? lyricsService.get(current.id) : null;
    if (!record) {
      statusBar?.updateLyrics(null);
      return;
    }
    const parsed = parseLrc(record.lines);
    const index = activeLyricIndex(
      parsed,
      player.view.positionSeconds + record.offsetMs / 1000,
    );
    statusBar?.updateLyrics(index >= 0 ? (parsed[index]?.text ?? null) : null);
  }

  async function loadLyrics(item: PlayableItem): Promise<void> {    lyricsController?.abort();
    const controller = new AbortController();
    lyricsController = controller;
    try {
      const record = await lyricsService.load(item, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      post({ type: 'lyrics/update', lyrics: record ? toLyricsView(record) : null });
      updateStatusBarLyric();
    } catch (error) {
      if (!controller.signal.aborted) {
        logger.error('lyrics load failed', error);
      }
    } finally {
      if (lyricsController === controller) {
        lyricsController = null;
      }
    }
  }

  async function startQrLogin(): Promise<void> {
    qrController?.abort();
    const controller = new AbortController();
    qrController = controller;
    try {
      const qr = await session.beginQrLogin(controller.signal);
      const svg = await renderQrSvg(qr.url);
      const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
      post({
        type: 'auth/qr',
        qr: { svgDataUrl, status: 'pending', message: '等待扫码' },
      });

      for (let attempt = 0; attempt < 90; attempt += 1) {
        await delay(2000);
        if (controller.signal.aborted) {
          return;
        }
        const result = await session.pollQrLogin(qr.qrcodeKey, controller.signal);
        post({
          type: 'auth/qr',
          qr: { svgDataUrl, status: result.status, message: result.message },
        });
        if (result.status === 'confirmed') {
          post({ type: 'account/update', account: session.state.account });
          post({ type: 'toast', message: '登录成功', level: 'info' });
          return;
        }
        if (result.status === 'expired' || result.status === 'error') {
          return;
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        post({
          type: 'error',
          code: 'LOGIN_REQUIRED',
          message: error instanceof Error ? error.message : '登录失败',
        });
      }
    } finally {
      if (qrController === controller) {
        qrController = null;
      }
    }
  }

  async function syncFavorites(collectionId: string): Promise<void> {
    const mid = session.state.account?.mid;
    if (!mid) {
      post({ type: 'toast', message: t('请先登录 B 站账号'), level: 'warn' });
      return;
    }
    post({ type: 'library/syncState', state: { collectionId, status: 'syncing' } });
    try {
      const result = await favorites.syncRemote(collectionId, mid, provider, { force: true });
      post({
        type: 'library/syncState',
        state: { collectionId, status: 'done', message: `新增 ${result.added} 首` },
      });
      post({ type: 'toast', message: `同步完成，新增 ${result.added} 首`, level: 'info' });
      post({
        type: 'library/update',
        library: toLibraryView(favorites.collections, repository.snapshot.history),
      });
      if (openCollectionId === collectionId) {
        postCollectionDetail(collectionId);
      }
    } catch (error) {
      post({
        type: 'library/syncState',
        state: {
          collectionId,
          status: 'failed',
          message: error instanceof PlayerError ? error.message : '同步失败',
        },
      });
      throw error;
    }
  }

  async function importPlaylist(): Promise<void> {
    if (importController) {
      post({ type: 'toast', message: '已有导入任务在进行中', level: 'warn' });
      return;
    }
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      title: '导入歌单',
      filters: { 歌单文件: ['json', 'm3u', 'm3u8', 'txt'] },
    });
    const uri = picked?.[0];
    if (!uri) {
      return;
    }
    const bytes = await vscode.workspace.fs.readFile(uri);
    const tracks = parsePlaylistContent(Buffer.from(bytes).toString('utf8'), uri.path);
    if (tracks.length === 0) {
      void vscode.window.showInformationMessage('没有可导入的歌曲。');
      return;
    }

    const collection = favorites.create(`导入 ${basename(uri.path)}`);
    const controller = new AbortController();
    importController = controller;
    const total = tracks.length;
    let processed = 0;
    let matched = 0;
    const matchedItems: PlayableItem[] = [];
    const postProgress = (): void => {
      post({
        type: 'import/state',
        state: {
          status: 'running',
          processed,
          total,
          matched,
          collectionName: collection.name,
        },
      });
    };
    postProgress();

    try {
      for (const track of tracks) {
        if (controller.signal.aborted) {
          break;
        }
        const query = buildImportQuery(track);
        if (query) {
          const page = await searchService.searchVideos(query, 1, controller.signal);
          const match = matchImportTrack(track, page.items);
          if (match) {
            matchedItems.push(toPlayableItem(match.candidate, Date.now()));
            matched += 1;
          }
        }
        processed += 1;
        if (processed % 5 === 0 || processed === total) {
          postProgress();
        }
      }

      if (controller.signal.aborted) {
        favorites.remove(collection.id);
        post({
          type: 'import/state',
          state: { status: 'cancelled', processed, total, matched },
        });
        post({ type: 'toast', message: '已取消导入', level: 'info' });
        return;
      }

      favorites.addItems(collection.id, matchedItems);
      post({
        type: 'import/state',
        state: { status: 'done', processed, total, matched, collectionName: collection.name },
      });
      if (matched === 0) {
        favorites.remove(collection.id);
        void vscode.window.showWarningMessage('没有匹配到歌曲。');
        return;
      }
      const choice = await vscode.window.showInformationMessage(
        `匹配 ${matched}/${total} 首，已加入收藏夹「${collection.name}」。`,
        '保留',
        '撤销',
      );
      if (choice !== '保留') {
        favorites.remove(collection.id);
      }
    } catch (error) {
      if (matchedItems.length === 0) {
        favorites.remove(collection.id);
      } else {
        favorites.addItems(collection.id, matchedItems);
      }
      post({
        type: 'import/state',
        state: {
          status: 'failed',
          processed,
          total,
          matched,
          message: error instanceof PlayerError ? error.message : '导入失败',
        },
      });
      throw error;
    } finally {
      if (importController === controller) {
        importController = null;
      }
    }
  }

  function effectiveFavoriteFolderId(): number {
    return settings.favoriteFolderId > 0
      ? settings.favoriteFolderId
      : (favoriteFolderOverride ?? 0);
  }

  async function resolveFavoriteTarget(): Promise<FavoriteFolder | null> {
    const mid = session.state.account?.mid;
    if (!mid) {
      return null;
    }
    const now = Date.now();
    if (!favoriteFoldersCache || now - favoriteFoldersCache.at > 5 * 60_000) {
      favoriteFoldersCache = { at: now, folders: await provider.favoriteFolders(mid) };
    }
    const folders = favoriteFoldersCache.folders;
    const configured = effectiveFavoriteFolderId();
    return (
      (configured > 0
        ? folders.find((folder) => folder.mediaId === configured)
        : undefined) ??
      folders.find((folder) => folder.isDefault) ??
      folders[0] ??
      null
    );
  }

  async function favoriteIdsFor(folderId: number, force = false): Promise<Set<string>> {
    const now = Date.now();
    if (
      !force &&
      favoriteIdsCache?.folderId === folderId &&
      now - favoriteIdsCache.at < 5 * 60_000
    ) {
      return favoriteIdsCache.ids;
    }
    const entries = await provider.favoriteResourceIds(folderId);
    const ids = new Set<string>();
    for (const entry of entries) {
      if (entry.aid > 0) {
        ids.add(`aid:${entry.aid}`);
      }
      if (entry.bvid) {
        ids.add(`bvid:${entry.bvid}`);
      }
    }
    favoriteIdsCache = { folderId, at: now, ids };
    return ids;
  }

  function favoriteKeys(item: PlayableItem): string[] {
    const keys: string[] = [];
    if (item.aid > 0) {
      keys.push(`aid:${item.aid}`);
    }
    if (item.bvid) {
      keys.push(`bvid:${item.bvid}`);
    }
    return keys;
  }

  async function refreshFavoriteBadge(): Promise<void> {
    const current = queue.view.currentItem;
    if (!current) {
      return;
    }
    let isFavorite = favorites.isFavorite(current);
    try {
      const target = await resolveFavoriteTarget();
      if (target) {
        const ids = await favoriteIdsFor(target.mediaId);
        isFavorite = favoriteKeys(current).some((key) => ids.has(key));
      }
    } catch {
      logger.warn('failed to refresh the favorite state');
    }
    const view = player.view;
    post({
      type: 'playback/status',
      playback: toPlaybackStatusView(view, isFavorite),
    });
  }

  async function favoriteToDefault(currentlyFavorite: boolean): Promise<void> {
    const item = queue.view.currentItem;
    if (!item) {
      post({ type: 'toast', message: t('当前没有播放条目'), level: 'warn' });
      return;
    }
    if (item.aid <= 0) {
      post({ type: 'toast', message: '当前条目缺少 AV 号，无法收藏', level: 'warn' });
      return;
    }
    await session.initialize();
    const mid = session.state.account?.mid;
    if (!mid) {
      post({ type: 'toast', message: t('请先登录 B 站账号'), level: 'warn' });
      return;
    }
    const csrf = session.csrfToken;
    if (!csrf) {
      post({ type: 'toast', message: '当前登录缺少 bili_jct，无法收藏', level: 'warn' });
      return;
    }

    const target = await resolveFavoriteTarget();
    if (!target) {
      post({ type: 'toast', message: '没有可用的 B 站收藏夹', level: 'warn' });
      return;
    }

    const ids = await favoriteIdsFor(target.mediaId);
    const keys = favoriteKeys(item);
    const already = currentlyFavorite;

    await provider.dealFavoriteResource(target.mediaId, item.aid, !already, csrf);
    for (const key of keys) {
      if (already) {
        ids.delete(key);
      } else {
        ids.add(key);
      }
    }
    favoriteIdsCache = { folderId: target.mediaId, at: Date.now(), ids };

    post({
      type: 'toast',
      message: already ? `已从「${target.title}」取消收藏` : `已收藏到「${target.title}」`,
      level: 'info',
    });
    const currentView = player.view;
    post({
      type: 'playback/status',
      playback: toPlaybackStatusView(currentView, !already),
    });

    let mirror = favorites.collections.find(
      (collection) => collection.remoteMediaId === target.mediaId,
    );
    if (!mirror) {
      mirror = favorites.create(target.title);
      favorites.linkRemote(mirror.id, target.mediaId);
    }
    const mirrorId = mirror.id;
    void favorites
      .syncRemote(mirrorId, mid, provider, { force: true })
      .then(() => {
        if (openCollectionId === mirrorId) {
          postCollectionDetail(mirrorId);
        }
        const view = player.view;
        post({
          type: 'playback/status',
          playback: toPlaybackStatusView(
            view,
            view.queue.currentItem ? favorites.isFavorite(view.queue.currentItem) : false,
          ),
        });
      })
      .catch(() => {
        logger.warn('failed to refresh the default favorite folder');
        post({ type: 'toast', message: t('收藏夹同步失败，请稍后重试'), level: 'warn' });
      });
  }

  function showDiagnostics(): void {
    const ffmpeg = findFfmpeg({ configuredPath: settings.ffmpegPath });
    logger.info(`VS Code ${vscode.version}`);
    logger.info(`FFmpeg: ${ffmpeg ? ffmpeg.source : 'not found'}`);
    logger.info(
      `Gateway: ${gateway.isRunning ? `running on 127.0.0.1:${gateway.runningPort}` : 'stopped'}`,
    );
    logger.info(`Login: ${session.state.account?.isLogin ? 'yes' : 'no'}`);
    output.show();
  }

  async function handleCommand(command: PlayerCommand): Promise<void> {
    switch (command.type) {
      case 'play':
        await player.playTrack(command.index);
        return;
      case 'pause':
        player.pause();
        return;
      case 'resume':
        await player.resume();
        return;
      case 'toggle':
        await player.toggle();
        return;
      case 'next':
        await player.next();
        return;
      case 'previous':
        await player.previous();
        return;
      case 'stop':
        player.stop();
        return;
      case 'seek':
        player.seek(command.seconds);
        return;
      case 'volume':
        player.setVolume(command.value);
        return;
      case 'mute':
        player.toggleMute();
        return;
      case 'speed':
        player.setSpeed(command.value);
        return;
      case 'mode':
        player.setMode(command.value);
        return;
      case 'mode/toggleShuffle':
        player.setMode(toggleShuffleMode(queue.view.mode));
        return;
      case 'mode/toggleRepeat':
        player.setMode(toggleRepeatMode(queue.view.mode));
        return;
      case 'queue/remove':
        queue.remove(command.index);
        return;
      case 'queue/move':
        queue.move(command.from, command.to);
        return;
      case 'queue/clear':
        queue.clear();
        player.stop();
        return;
      case 'queue/play':
        await player.playTrack(command.index);
        return;
      case 'addByUrl':
        await addTrack(command.value, false);
        return;
      case 'addAndPlay':
        await addTrack(command.value, true);
        return;
      case 'part/select':
      case 'part/previous':
      case 'part/next': {
        const current = queue.view.currentItem;
        if (!current) {
          return;
        }
        const target =
          command.type === 'part/select'
            ? command.pageNumber
            : command.type === 'part/next'
              ? 'next'
              : 'previous';
        const selection = await partNavigator.select(current, target);
        if (selection) {
          await player.playTrack(selection.index);
        }
        return;
      }
      case 'popular/refresh':
        await loadPopular();
        return;
      case 'search':
        await runSearch(command.query, command.page, command.resultType);
        return;
      case 'search/suggest':
        suggestScheduler.schedule(command.term);
        return;
      case 'search/historyRemove':
        await searchService.removeHistory(command.query);
        post({ type: 'search/history', history: [...searchService.history] });
        return;
      case 'search/historyClear':
        await searchService.clearHistory();
        post({ type: 'search/history', history: [] });
        return;
      case 'history/remove':
        repository.update((state) => ({
          ...state,
          history: state.history.filter((entry) => entry.itemId !== command.itemId),
        }));
        post({
          type: 'library/update',
          library: toLibraryView(favorites.collections, repository.snapshot.history),
        });
        return;
      case 'history/clear': {
        const choice = await vscode.window.showWarningMessage(
          '清空最近播放记录？',
          { modal: true },
          '清空',
        );
        if (choice !== '清空') {
          return;
        }
        repository.update((state) => ({ ...state, history: [] }));
        post({
          type: 'library/update',
          library: toLibraryView(favorites.collections, repository.snapshot.history),
        });
        return;
      }
      case 'library/sync':
        await syncFavorites(command.collectionId);
        return;
      case 'library/createRemote': {
        await session.initialize();
        const csrf = session.csrfToken;
        if (!csrf) {
          post({ type: 'toast', message: t('请先登录 B 站账号'), level: 'warn' });
          return;
        }
        const title = await vscode.window.showInputBox({
          title: '新建 B 站收藏夹',
          prompt: '收藏夹名称',
        });
        if (!title) {
          return;
        }
        const mediaId = await provider.createFavoriteFolder(title, csrf);
        post({
          type: 'toast',
          message: mediaId
            ? `已创建 B 站收藏夹「${title}」`
            : `已在 B 站创建「${title}」，可用「导入收藏夹」同步`,
          level: 'info',
        });
        return;
      }
      case 'library/deleteRemote': {
        const collection = favorites.find(command.collectionId);
        if (!collection?.remoteMediaId) {
          post({ type: 'toast', message: '只能删除已关联的 B 站收藏夹', level: 'warn' });
          return;
        }
        const choice = await vscode.window.showWarningMessage(
          `删除 B 站收藏夹「${collection.name}」？这会修改你的 B 站账号。`,
          { modal: true },
          '删除',
        );
        if (choice !== '删除') {
          return;
        }
        const csrf = session.csrfToken;
        if (!csrf) {
          post({ type: 'toast', message: '当前登录缺少 bili_jct', level: 'warn' });
          return;
        }
        await provider.deleteFavoriteFolder(collection.remoteMediaId, csrf);
        favorites.remove(collection.id);
        openCollectionId = null;
        post({ type: 'library/detail', detail: null });
        post({ type: 'toast', message: '已删除 B 站收藏夹', level: 'info' });
        return;
      }
      case 'library/addRemote': {
        await session.initialize();
        const mid = session.state.account?.mid;
        if (!mid) {
          post({ type: 'toast', message: t('请先登录 B 站账号'), level: 'warn' });
          return;
        }
        const folders = await provider.favoriteFolders(mid);
        if (folders.length === 0) {
          post({ type: 'toast', message: '没有可用的 B 站收藏夹', level: 'warn' });
          return;
        }
        const picked = await vscode.window.showQuickPick(
          folders.map((folder) => ({
            label: folder.title,
            description: `${folder.itemCount} 首`,
            mediaId: folder.mediaId,
          })),
          { title: '添加 B 站收藏夹' },
        );
        if (!picked) {
          return;
        }
        let collection = favorites.collections.find(
          (entry) => entry.remoteMediaId === picked.mediaId,
        );
        if (!collection) {
          collection = favorites.create(picked.label);
          favorites.linkRemote(collection.id, picked.mediaId);
        }
        const result = await favorites.syncRemote(collection.id, mid, provider, {
          force: true,
        });
        post({ type: 'toast', message: `已同步 ${result.added} 首`, level: 'info' });
        postCollectionDetail(collection.id);
        return;
      }
      case 'library/play': {
        const collection = favorites.find(command.collectionId);
        const item = collection?.items[command.index];
        if (!item) {
          post({ type: 'toast', message: '收藏夹中没有可播放的歌曲', level: 'warn' });
          return;
        }
        const existing = queue.view.items.findIndex((entry) => entry.id === item.id);
        if (existing >= 0) {
          await player.playTrack(existing);
        } else {
          queue.add(item, 'start');
          await player.playTrack(0);
        }
        return;
      }
      case 'library/open':
        postCollectionDetail(command.collectionId);
        return;
      case 'library/close':
        openCollectionId = null;
        post({ type: 'library/detail', detail: null });
        return;
      case 'library/removeItem':
        favorites.removeItem(command.collectionId, command.itemId);
        postCollectionDetail(command.collectionId);
        return;
      case 'toggleFavorite':
        await favoriteToDefault(command.currentlyFavorite);
        return;
      case 'favorite/selectTarget': {
        await session.initialize();
        const mid = session.state.account?.mid;
        if (!mid) {
          post({ type: 'toast', message: t('请先登录 B 站账号'), level: 'warn' });
          return;
        }
        favoriteFoldersCache = null;
        const folders = await provider.favoriteFolders(mid);
        favoriteFoldersCache = { at: Date.now(), folders };
        const picked = await vscode.window.showQuickPick(
          folders.map((folder) => ({
            label: folder.title,
            description: folder.isDefault
              ? 'B 站默认收藏夹'
              : `${folder.itemCount} 首`,
            mediaId: folder.mediaId,
          })),
          { title: '选择收藏目标收藏夹' },
        );
        if (!picked) {
          return;
        }
        await vscode.workspace
          .getConfiguration(SETTINGS_SECTION)
          .update('favoriteFolderId', picked.mediaId, vscode.ConfigurationTarget.Global)
          .then(undefined, () => undefined);
        favoriteFolderOverride = picked.mediaId;
        void context.globalState.update('bilibiliAudio.favoriteFolderId', picked.mediaId);
        favoriteIdsCache = null;
        postSettingsState();
        post({ type: 'toast', message: `收藏目标已设为「${picked.label}」`, level: 'info' });
        void refreshFavoriteBadge();
        return;
      }
      case 'comments/load':
        await loadComments();
        return;
      case 'comments/replies':
        await loadReplies(command.root, command.page);
        return;
      case 'comments/post': {
        const current = queue.view.currentItem;
        if (!current) {
          post({ type: 'toast', message: t('当前没有播放条目'), level: 'warn' });
          return;
        }
        const csrf = session.csrfToken;
        if (!csrf) {
          post({ type: 'toast', message: t('请先登录 B 站账号'), level: 'warn' });
          return;
        }
        post({ type: 'comments/postState', state: { sending: true } });
        try {
          const posted = await provider.postComment(current.aid, command.message, csrf);
          if (!commentsState || commentsState.trackId !== current.id) {
            commentsState = { trackId: current.id, items: [], hasMore: true, loading: false };
            repliesState.clear();
          }
          if (posted) {
            commentsState.items = [
              posted,
              ...commentsState.items.filter((item) => item.rpid !== posted.rpid),
            ];
            postComments();
          }
          post({ type: 'comments/postState', state: { sending: false } });
          post({ type: 'toast', message: '评论已发布', level: 'info' });
        } catch (error) {
          post({
            type: 'comments/postState',
            state: {
              sending: false,
              error: error instanceof PlayerError ? error.message : '评论发布失败',
            },
          });
        }
        return;
      }
      case 'importPlaylist':
        await importPlaylist();
        return;
      case 'favoriteToBilibili':
        await favoriteToBilibili();
        return;
      case 'import/cancel':
        importController?.abort();
        return;
      case 'auth/startQr':
        await startQrLogin();
        return;
      case 'auth/pollQr':
        return;
      case 'auth/cancel':
        qrController?.abort();
        return;
      case 'auth/logout':
        await session.logout();
        post({ type: 'account/update', account: null });
        return;
      case 'auth/setCookie':
        await promptSetCookie();
        return;
      case 'sleepTimer':
        sleepTimer.start(command.minutes, command.action);
        post({
          type: 'toast',
          message: `已设置 ${command.minutes} 分钟睡眠定时`,
          level: 'info',
        });
        postSleepTimerState();
        return;
      case 'sleepTimer/cancel':
        sleepTimer.cancel();
        postSleepTimerState();
        post({ type: 'toast', message: '已取消睡眠定时', level: 'info' });
        return;
      case 'lyric/offset': {
        const trackId = queue.view.currentItem?.id;
        if (!trackId) {
          return;
        }
        const existing = lyricsService.get(trackId);
        const updated = lyricsService.setOffset(
          trackId,
          (existing?.offsetMs ?? 0) + command.deltaMs,
        );
        if (updated) {
          post({ type: 'lyrics/update', lyrics: toLyricsView(updated) });
          updateStatusBarLyric();
        }
        return;
      }
      case 'cache/refresh':
        post({ type: 'cache/stats', stats: cache.stats });
        return;
      case 'cache/clear':
        await cache.clear();
        post({ type: 'cache/stats', stats: cache.stats });
        post({ type: 'toast', message: '音频缓存已清理', level: 'info' });
        return;
      case 'settings/refresh':
        postSettingsState();
        return;
      case 'settings/setQuality':
        await vscode.workspace
          .getConfiguration(SETTINGS_SECTION)
          .update('defaultQuality', command.value, vscode.ConfigurationTarget.Global);
        postSettingsState();
        return;
      case 'settings/setAccent':
        await vscode.workspace
          .getConfiguration(SETTINGS_SECTION)
          .update('accentFromCover', command.value, vscode.ConfigurationTarget.Global);
        postSettingsState();
        return;
      case 'settings/setStatusBarControls':
        await vscode.workspace
          .getConfiguration(SETTINGS_SECTION)
          .update('statusBar.showControls', command.value, vscode.ConfigurationTarget.Global);
        postSettingsState();
        return;
      case 'settings/setStatusBarTrack':
        await vscode.workspace
          .getConfiguration(SETTINGS_SECTION)
          .update('statusBar.showTrack', command.value, vscode.ConfigurationTarget.Global);
        postSettingsState();
        return;
      case 'settings/setStatusBarLyrics':
        await vscode.workspace
          .getConfiguration(SETTINGS_SECTION)
          .update('statusBar.showLyrics', command.value, vscode.ConfigurationTarget.Global);
        postSettingsState();
        updateStatusBarLyric();
        return;
      case 'settings/setTheme': {
        try {
          await vscode.workspace
            .getConfiguration(SETTINGS_SECTION)
            .update('colorTheme', command.value, vscode.ConfigurationTarget.Global);
          colorThemeOverride = null;
          void context.globalState.update('bilibiliAudio.colorThemeOverride', undefined);
          postSettingsState();
        } catch (error) {
          logger.error('failed to persist the color theme', error);
          colorThemeOverride = command.value;
          void context.globalState.update('bilibiliAudio.colorThemeOverride', command.value);
          postSettingsState(command.value);
          post({
            type: 'toast',
            message: '主题已应用，并保存在扩展存储中',
            level: 'info',
          });
        }
        return;
      }
      case 'settings/setWasmFfmpeg':
        await vscode.workspace
          .getConfiguration(SETTINGS_SECTION)
          .update('preferWasmFfmpeg', command.value, vscode.ConfigurationTarget.Global);
        postSettingsState();
        return;
      case 'settings/setLocale': {
        try {
          await vscode.workspace
            .getConfiguration(SETTINGS_SECTION)
            .update('locale', command.value, vscode.ConfigurationTarget.Global);
          localeOverride = null;
          void context.globalState.update('bilibiliAudio.localeOverride', undefined);
        } catch (error) {
          logger.error('failed to persist the locale', error);
          localeOverride = command.value;
          void context.globalState.update('bilibiliAudio.localeOverride', command.value);
          post({
            type: 'toast',
            message: '语言已应用，并保存在扩展存储中',
            level: 'info',
          });
        }
        resolvedLocale = resolveLocale(effectiveLocaleSetting(), vscode.env.language);
        postSettingsState();
        return;
      }
      case 'openSettings':
        await vscode.commands.executeCommand(
          'workbench.action.openSettings',
          SETTINGS_SECTION,
        );
        return;
    }
  }

  const viewProvider = new PlayerViewProvider(context.extensionUri, {
    onReady: async () => {
      if (remoteUnsupported) {
        post({
          type: 'error',
          code: 'UNSUPPORTED',
          message:
            '远程 / 网页环境中无法访问本机音频网关，播放功能暂不可用。请在本机桌面版 VS Code 中使用。',
        });
      } else {
        try {
          if (!gateway.isRunning) {
            await gateway.start();
          }
          coverProxy ??= new CoverProxy(gateway);
        } catch (error) {
          logger.error('cover proxy unavailable', error);
        }
      }
      sendSnapshot();
      post({ type: 'cache/stats', stats: cache.stats });
      postSettingsState();
      postSleepTimerState();
      const restored = player.view.queue.currentItem;
      if (restored) {
        const cachedLyrics = lyricsService.get(restored.id);
        post({
          type: 'lyrics/update',
          lyrics: cachedLyrics ? toLyricsView(cachedLyrics) : null,
        });
        void postParts(restored);
      }
      post({
        type: 'search/results',
        search: {
          query: '',
          resultType: 'video',
          page: 1,
          hasMore: false,
          history: [...searchService.history],
        },
      });
      try {
        const state = await session.initialize();
        post({ type: 'account/update', account: state.account });
      } catch (error) {
        logger.error('account refresh failed', error);
      }
    },
    onCommand: (command) =>
      handleCommand(command).catch((error: unknown) => {
        logger.error('command failed', error);
        post({
          type: 'error',
          code: error instanceof PlayerError ? error.code : 'UNKNOWN',
          message:
            error instanceof PlayerError
              ? error.message
              : `操作失败：${error instanceof Error ? error.message : '未知错误'}`,
        });
      }),
    onAudioEnded: async (trackId) => {
      if (trackId !== queue.view.currentItem?.id) {
        return;
      }
      if (queue.view.mode !== 'singleRepeat') {
        try {
          const current = queue.view.currentItem;
          const index = current ? await partNavigator.advance(current) : null;
          if (index !== null) {
            await player.playTrack(index);
            return;
          }
        } catch (error) {
          logger.error('failed to advance to the next part', error);
        }
      }
      await player.onEnded();
    },
    onAudioError: (trackId, code, message) => {
      if (trackId !== queue.view.currentItem?.id) {
        return;
      }
      if (retriedTrackId !== trackId) {
        retriedTrackId = trackId;
        logger.warn(
          `音频播放失败（${message ?? `code ${code ?? 'unknown'}`}），自动重试一次`,
        );
        void player.playTrack();
        return;
      }
      const detail = message ?? `code ${code ?? 'unknown'}`;
      player.onError(new Error(`音频播放失败：${detail}`));
    },
    onAudioTimeUpdate: (trackId, position, duration) => {
      if (trackId === queue.view.currentItem?.id) {
        player.onTimeUpdate(position, duration);
        updateStatusBarLyric();
        const now = Date.now();
        if (
          now - lastResumeSaveAt > 5000 &&
          duration > 0 &&
          position > 5 &&
          position < duration - 10
        ) {
          lastResumeSaveAt = now;
          resumeStore.set(trackId, position);
        }
      }
    },
    onAudioState: (trackId, playing) => {
      if (trackId !== queue.view.currentItem?.id) {
        return;
      }
      if (playing) {
        player.markPlaying();
      } else {
        player.markPaused();
      }
    },
    onAudioSeekable: (trackId, seekable) => {
      if (trackId === queue.view.currentItem?.id) {
        player.setSeekable(seekable);
      }
    },
    onWasmFallback: async (trackId) => {
      if (trackId !== queue.view.currentItem?.id) {
        return;
      }
      logger.warn('FFmpeg WASM failed, falling back to system FFmpeg');
      preferSystemTranscode = true;
      try {
        await player.playTrack();
      } finally {
        preferSystemTranscode = false;
      }
    },
  });
  post = (message) => viewProvider.post(message);
  context.subscriptions.push(viewProvider);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(PlayerViewProvider.viewType, viewProvider, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );

  registerCommands(context, {
    provider: viewProvider,
    togglePlayer: () => viewProvider.toggle(),
    player,
    queue,
    session,
    favorites,
    sleepTimer,
    logger,
    addTrack,
    runSearch,
    syncFavorites,
    importPlaylist,
    favoriteToDefault: () => {
      const current = queue.view.currentItem;
      return favoriteToDefault(current ? favorites.isFavorite(current) : false);
    },
    favoriteToBilibili,
    startQrLogin,
    promptSetCookie,
    post,
    showDiagnostics,
  });

  void session.loadCredentials();
}

export function deactivate(): void {
  // All resources are owned by context.subscriptions.
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
