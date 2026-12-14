/**
 * Shared contract between the extension host and the webview.
 * This module is bundled into both sides, so it must stay free of
 * `vscode`, Node and DOM dependencies.
 */
import { LOCALE_IDS, type LocaleId, type ResolvedLocale } from './i18n';

export const PROTOCOL_VERSION = 1 as const;

export type QueueMode = 'sequence' | 'singleRepeat' | 'shuffle';

export type AudioQualityView = 'auto' | 'hires' | 'k192' | 'k132';

export const COLOR_THEME_IDS = [
  'auto',
  'sakura',
  'ocean',
  'forest',
  'sunset',
  'violet',
] as const;

export type ColorThemeId = (typeof COLOR_THEME_IDS)[number];

export interface SettingsStateView {
  quality: AudioQualityView;
  accentFromCover: boolean;
  statusBarControls: boolean;
  statusBarTrack: boolean;
  statusBarLyrics: boolean;
  colorTheme: ColorThemeId;
  preferWasmFfmpeg: boolean;
  favoriteFolderId: number;
  locale: ResolvedLocale;
  localeSetting: LocaleId;
  ffmpeg: { available: boolean; source?: 'configured' | 'path' | 'managed' };
}

export type PlaybackStatus =
  | 'idle'
  | 'resolving'
  | 'ready'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'ended'
  | 'error';

export interface TrackView {
  id: string;
  title: string;
  songTitle?: string;
  artist?: string;
  author: string;
  coverUrl?: string;
  durationSeconds?: number;
  pageTitle?: string;
  kind: 'music' | 'spoken';
  bvid?: string;
  aid?: number;
  coverFallbackUrl?: string;
}

export interface QueueView {
  items: TrackView[];
  currentIndex: number | null;
  currentItemId: string | null;
  mode: QueueMode;
}

export interface PlaybackStatusView {
  status: PlaybackStatus;
  positionSeconds: number;
  durationSeconds: number | null;
  volume: number;
  muted: boolean;
  speed: number;
  canSeek?: boolean;
  isFavorite?: boolean;
  errorMessage?: string;
}

export interface SessionView {
  trackId: string;
  mediaUrl: string;
  durationSeconds?: number;
  transcode?: 'wasm' | 'system' | 'none';
  startSeconds?: number;
}

export interface PartItemView {
  pageNumber: number;
  cid: number;
  title: string;
  durationSeconds?: number;
}

export interface PartsView {
  trackId: string;
  currentCid?: number;
  currentPage?: number;
  items: PartItemView[];
}

export interface LyricsView {
  trackId: string;
  lines: string[];
  translatedLines?: string[];
  offsetMs: number;
}

export interface LibraryCollectionView {
  id: string;
  name: string;
  kind: 'music' | 'spoken';
  count: number;
  remoteMediaId?: number;
  lastSyncedAt?: number;
}

export interface LibraryView {
  collections: LibraryCollectionView[];
  history?: LibraryHistoryView[];
}

export interface LibraryDetailView {
  collectionId: string;
  name: string;
  items: TrackView[];
  isRemote?: boolean;
}

export interface ImportStateView {
  status: 'idle' | 'running' | 'done' | 'cancelled' | 'failed';
  processed: number;
  total: number;
  matched: number;
  collectionName?: string;
  message?: string;
}

export interface LibrarySyncStateView {
  collectionId: string;
  status: 'syncing' | 'done' | 'failed';
  message?: string;
}

export interface SleepTimerView {
  active: boolean;
  endsAt?: number;
  action?: 'pause' | 'stop';
}

export interface CommentItemView {
  rpid: string;
  author: string;
  avatarUrl?: string;
  content: string;
  likeCount: number;
  replyCount: number;
  createdAt: number;
}

export interface CommentsView {
  trackId: string;
  items: CommentItemView[];
  hasMore: boolean;
  loading: boolean;
  cursor?: string;
  total?: number;
  error?: string;
}

export interface CommentRepliesView {
  root: string;
  items: CommentItemView[];
  page: number;
  hasMore: boolean;
  loading: boolean;
  error?: string;
}

export interface CommentPostStateView {
  sending: boolean;
  error?: string;
}

export interface LibraryHistoryView {
  itemId: string;
  title: string;
  artist?: string;
  author: string;
  playedAt: number;
  bvid?: string;
  aid?: number;
  page?: number;
  pageTitle?: string;
  coverUrl?: string;
}

export interface SearchVideoView {
  aid: number;
  bvid: string;
  title: string;
  author: string;
  coverUrl?: string;
  durationText: string;
}

export interface SearchUserView {
  mid: number;
  name: string;
  avatarUrl?: string;
  sign: string;
}

export interface SearchView {
  query: string;
  resultType: 'video' | 'user';
  page: number;
  hasMore: boolean;
  videos?: SearchVideoView[];
  users?: SearchUserView[];
  suggestions?: string[];
  history?: string[];
  error?: string;
}

export interface PopularView {
  items: SearchVideoView[];
  error?: string;
}

export interface AuthQrView {
  svgDataUrl: string;
  status: 'pending' | 'scanned' | 'confirmed' | 'expired' | 'error';
  message: string;
}

export interface AccountView {
  isLogin: boolean;
  uname?: string;
  faceUrl?: string;
}

export interface PlayerSnapshotView {
  queue: QueueView;
  playback: PlaybackStatusView;
  library: LibraryView;
  lyrics: LyricsView | null;
  account: AccountView | null;
  accentFromCover?: boolean;
}

export type PlayerCommand =
  | { type: 'play'; index?: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'toggle' }
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'stop' }
  | { type: 'seek'; seconds: number }
  | { type: 'volume'; value: number }
  | { type: 'mute' }
  | { type: 'speed'; value: number }
  | { type: 'mode'; value: QueueMode }
  | { type: 'mode/toggleShuffle' }
  | { type: 'mode/toggleRepeat' }
  | { type: 'queue/remove'; index: number }
  | { type: 'queue/move'; from: number; to: number }
  | { type: 'queue/clear' }
  | { type: 'queue/play'; index: number }
  | { type: 'part/select'; pageNumber: number }
  | { type: 'part/previous' }
  | { type: 'part/next' }
  | { type: 'addByUrl'; value: string }
  | { type: 'addAndPlay'; value: string }
  | { type: 'search'; query: string; page: number; resultType: 'video' | 'user' }
  | { type: 'search/suggest'; term: string }
  | { type: 'search/historyRemove'; query: string }
  | { type: 'search/historyClear' }
  | { type: 'history/remove'; itemId: string }
  | { type: 'history/clear' }
  | { type: 'popular/refresh' }
  | { type: 'library/sync'; collectionId: string }
  | { type: 'library/play'; collectionId: string; index: number }
  | { type: 'library/open'; collectionId: string }
  | { type: 'library/close' }
  | { type: 'library/removeItem'; collectionId: string; itemId: string }
  | { type: 'library/createRemote' }
  | { type: 'library/deleteRemote'; collectionId: string }
  | { type: 'library/addRemote' }
  | { type: 'toggleFavorite'; currentlyFavorite: boolean }
  | { type: 'favoriteToBilibili' }
  | { type: 'favorite/selectTarget' }
  | { type: 'importPlaylist' }
  | { type: 'import/cancel' }
  | { type: 'auth/startQr' }
  | { type: 'auth/pollQr'; key: string }
  | { type: 'auth/cancel' }
  | { type: 'auth/logout' }
  | { type: 'auth/setCookie' }
  | { type: 'sleepTimer'; minutes: number; action: 'pause' | 'stop' }
  | { type: 'sleepTimer/cancel' }
  | { type: 'comments/load' }
  | { type: 'comments/replies'; root: string; page: number }
  | { type: 'comments/post'; message: string }
  | { type: 'lyric/offset'; deltaMs: number }
  | { type: 'cache/refresh' }
  | { type: 'cache/clear' }
  | { type: 'settings/setQuality'; value: AudioQualityView }
  | { type: 'settings/setAccent'; value: boolean }
  | { type: 'settings/setStatusBarControls'; value: boolean }
  | { type: 'settings/setStatusBarTrack'; value: boolean }
  | { type: 'settings/setStatusBarLyrics'; value: boolean }
  | { type: 'settings/setTheme'; value: ColorThemeId }
  | { type: 'settings/setWasmFfmpeg'; value: boolean }
  | { type: 'settings/setLocale'; value: LocaleId }
  | { type: 'settings/refresh' }
  | { type: 'openSettings' };

export type WebviewToHostMessage =
  | { type: 'webview/ready'; version: typeof PROTOCOL_VERSION }
  | { type: 'command'; command: PlayerCommand }
  | { type: 'audio/ended'; trackId: string }
  | { type: 'audio/error'; trackId: string; code?: number; message?: string }
  | { type: 'audio/timeupdate'; trackId: string; positionSeconds: number; durationSeconds: number }
  | { type: 'audio/state'; trackId: string; playing: boolean }
  | { type: 'audio/seekable'; trackId: string; seekable: boolean }
  | { type: 'audio/volumechange'; volume: number; muted: boolean }
  | { type: 'audio/wasmFallback'; trackId: string };

export type HostToWebviewMessage =
  | { type: 'state/snapshot'; snapshot: PlayerSnapshotView }
  | { type: 'queue/update'; queue: QueueView }
  | { type: 'playback/status'; playback: PlaybackStatusView }
  | { type: 'playback/session'; session: SessionView }
  | { type: 'playback/seek'; positionSeconds: number }
  | { type: 'playback/stopped' }
  | { type: 'parts/update'; parts: PartsView | null }
  | { type: 'lyrics/update'; lyrics: LyricsView | null }
  | { type: 'library/update'; library: LibraryView }
  | { type: 'library/detail'; detail: LibraryDetailView | null }
  | { type: 'import/state'; state: ImportStateView }
  | { type: 'library/syncState'; state: LibrarySyncStateView }
  | { type: 'sleepTimer/state'; state: SleepTimerView }
  | { type: 'comments/update'; comments: CommentsView }
  | { type: 'comments/replies'; replies: CommentRepliesView }
  | { type: 'comments/postState'; state: CommentPostStateView }
  | { type: 'search/results'; search: SearchView }
  | { type: 'popular/results'; popular: PopularView }
  | { type: 'search/history'; history: string[] }
  | { type: 'auth/qr'; qr: AuthQrView }
  | { type: 'account/update'; account: AccountView | null }
  | { type: 'cache/stats'; stats: { sizeBytes: number; limitBytes: number; count: number } }
  | { type: 'settings/state'; settings: SettingsStateView }
  | { type: 'error'; code: string; message: string }
  | { type: 'toast'; message: string; level: 'info' | 'warn' | 'error' };

const MAX_STRING = 2000;
const MAX_INDEX = 1_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isIndex(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0 && value <= MAX_INDEX;
}

function isShortString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_STRING;
}

function isQueueMode(value: unknown): value is QueueMode {
  return value === 'sequence' || value === 'singleRepeat' || value === 'shuffle';
}

function isResultType(value: unknown): value is 'video' | 'user' {
  return value === 'video' || value === 'user';
}

function parseCommentItemView(value: unknown): CommentItemView | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    !isShortString(value.rpid) ||
    typeof value.author !== 'string' ||
    typeof value.content !== 'string' ||
    !isFiniteNumber(value.likeCount) ||
    !isFiniteNumber(value.replyCount) ||
    !isFiniteNumber(value.createdAt)
  ) {
    return null;
  }
  return {
    rpid: value.rpid,
    author: value.author.slice(0, 200),
    content: value.content.slice(0, 2000),
    likeCount: value.likeCount,
    replyCount: value.replyCount,
    createdAt: value.createdAt,
    ...(typeof value.avatarUrl === 'string'
      ? { avatarUrl: value.avatarUrl.slice(0, 2000) }
      : {}),
  };
}

type FieldKind =
  | 'string'
  | 'number'
  | 'index'
  | 'optionalIndex'
  | 'mode'
  | 'action'
  | 'resultType'
  | 'quality'
  | 'boolean'
  | 'theme'
  | 'locale';

const COMMAND_SCHEMA: Readonly<Record<string, Readonly<Record<string, FieldKind>>>> = {
  play: { index: 'optionalIndex' },
  pause: {},
  resume: {},
  toggle: {},
  next: {},
  previous: {},
  stop: {},
  seek: { seconds: 'number' },
  volume: { value: 'number' },
  mute: {},
  speed: { value: 'number' },
  mode: { value: 'mode' },
  'mode/toggleShuffle': {},
  'mode/toggleRepeat': {},
  'queue/remove': { index: 'index' },
  'queue/move': { from: 'index', to: 'index' },
  'queue/clear': {},
  'queue/play': { index: 'index' },
  'part/select': { pageNumber: 'index' },
  'part/previous': {},
  'part/next': {},
  addByUrl: { value: 'string' },
  addAndPlay: { value: 'string' },
  search: { query: 'string', page: 'index', resultType: 'resultType' },
  'search/suggest': { term: 'string' },
  'search/historyRemove': { query: 'string' },
  'search/historyClear': {},
  'popular/refresh': {},
  'history/remove': { itemId: 'string' },
  'history/clear': {},
  'library/sync': { collectionId: 'string' },
  'library/play': { collectionId: 'string', index: 'index' },
  'library/open': { collectionId: 'string' },
  'library/close': {},
  'library/removeItem': { collectionId: 'string', itemId: 'string' },
  'library/createRemote': {},
  'library/deleteRemote': { collectionId: 'string' },
  'library/addRemote': {},
  toggleFavorite: { currentlyFavorite: 'boolean' },
  favoriteToBilibili: {},
  'favorite/selectTarget': {},
  importPlaylist: {},
  'import/cancel': {},
  'auth/startQr': {},
  'auth/pollQr': { key: 'string' },
  'auth/cancel': {},
  'auth/logout': {},
  'auth/setCookie': {},
  sleepTimer: { minutes: 'number', action: 'action' },
  'sleepTimer/cancel': {},
  'comments/load': {},
  'comments/replies': { root: 'string', page: 'index' },
  'comments/post': { message: 'string' },
  'lyric/offset': { deltaMs: 'number' },
  'cache/refresh': {},
  'cache/clear': {},
  'settings/setQuality': { value: 'quality' },
  'settings/setAccent': { value: 'boolean' },
  'settings/setStatusBarControls': { value: 'boolean' },
  'settings/setStatusBarTrack': { value: 'boolean' },
  'settings/setStatusBarLyrics': { value: 'boolean' },
  'settings/setTheme': { value: 'theme' },
  'settings/setWasmFfmpeg': { value: 'boolean' },
  'settings/setLocale': { value: 'locale' },
  'settings/refresh': {},
  openSettings: {},
};

const INVALID = Symbol('invalid');
const OPTIONAL_MISSING = Symbol('optional-missing');

function parseField(raw: unknown, kind: FieldKind): unknown {
  switch (kind) {
    case 'optionalIndex':
      if (raw === undefined) {
        return OPTIONAL_MISSING;
      }
      return isIndex(raw) ? raw : INVALID;
    case 'index':
      return isIndex(raw) ? raw : INVALID;
    case 'number':
      return isFiniteNumber(raw) && Math.abs(raw) <= 1_000_000_000 ? raw : INVALID;
    case 'string':
      return isShortString(raw) ? raw : INVALID;
    case 'mode':
      return isQueueMode(raw) ? raw : INVALID;
    case 'action':
      return raw === 'pause' || raw === 'stop' ? raw : INVALID;
    case 'resultType':
      return isResultType(raw) ? raw : INVALID;
    case 'quality':
      return raw === 'auto' || raw === 'hires' || raw === 'k192' || raw === 'k132'
        ? raw
        : INVALID;
    case 'boolean':
      return typeof raw === 'boolean' ? raw : INVALID;
    case 'theme':
      return typeof raw === 'string' && (COLOR_THEME_IDS as readonly string[]).includes(raw)
        ? raw
        : INVALID;
    case 'locale':
      return typeof raw === 'string' && (LOCALE_IDS as readonly string[]).includes(raw)
        ? raw
        : INVALID;
    default:
      return INVALID;
  }
}

function parseCommand(value: unknown): PlayerCommand | null {
  if (!isRecord(value) || typeof value.type !== 'string') {
    return null;
  }
  const schema = COMMAND_SCHEMA[value.type];
  if (!schema) {
    return null;
  }
  const result: Record<string, unknown> = { type: value.type };
  for (const [field, kind] of Object.entries(schema)) {
    const parsed = parseField(value[field], kind);
    if (parsed === INVALID) {
      return null;
    }
    if (parsed !== OPTIONAL_MISSING) {
      result[field] = parsed;
    }
  }
  // Every field was validated against COMMAND_SCHEMA above.
  return result as PlayerCommand;
}

export function parseWebviewMessage(value: unknown): WebviewToHostMessage | null {
  if (!isRecord(value) || typeof value.type !== 'string') {
    return null;
  }
  switch (value.type) {
    case 'webview/ready':
      return value.version === PROTOCOL_VERSION
        ? { type: 'webview/ready', version: PROTOCOL_VERSION }
        : null;
    case 'command': {
      const command = parseCommand(value.command);
      return command ? { type: 'command', command } : null;
    }
    case 'audio/ended':
      return isShortString(value.trackId) ? { type: 'audio/ended', trackId: value.trackId } : null;
    case 'audio/error': {
      if (!isShortString(value.trackId)) {
        return null;
      }
      if (value.code !== undefined && !isFiniteNumber(value.code)) {
        return null;
      }
      if (value.message !== undefined && typeof value.message !== 'string') {
        return null;
      }
      return {
        type: 'audio/error',
        trackId: value.trackId,
        ...(value.code !== undefined ? { code: value.code } : {}),
        ...(value.message !== undefined ? { message: value.message.slice(0, 500) } : {}),
      };
    }
    case 'audio/timeupdate':
      return isShortString(value.trackId) &&
        isFiniteNumber(value.positionSeconds) &&
        value.positionSeconds >= 0 &&
        isFiniteNumber(value.durationSeconds) &&
        value.durationSeconds >= 0
        ? {
            type: 'audio/timeupdate',
            trackId: value.trackId,
            positionSeconds: value.positionSeconds,
            durationSeconds: value.durationSeconds,
          }
        : null;
    case 'audio/state':
      return isShortString(value.trackId) && typeof value.playing === 'boolean'
        ? { type: 'audio/state', trackId: value.trackId, playing: value.playing }
        : null;
    case 'audio/seekable':
      return isShortString(value.trackId) && typeof value.seekable === 'boolean'
        ? { type: 'audio/seekable', trackId: value.trackId, seekable: value.seekable }
        : null;
    case 'audio/volumechange':
      return isFiniteNumber(value.volume) && value.volume >= 0 && value.volume <= 1 && typeof value.muted === 'boolean'
        ? { type: 'audio/volumechange', volume: value.volume, muted: value.muted }
        : null;
    case 'audio/wasmFallback':
      return isShortString(value.trackId)
        ? { type: 'audio/wasmFallback', trackId: value.trackId }
        : null;
    default:
      return null;
  }
}

const HOST_MESSAGE_TYPES = new Set([
  'state/snapshot',
  'queue/update',
  'playback/status',
  'playback/session',
  'playback/seek',
  'playback/stopped',
  'parts/update',
  'lyrics/update',
  'library/update',
  'library/detail',
  'import/state',
  'library/syncState',
  'sleepTimer/state',
  'comments/update',
  'comments/replies',
  'comments/postState',
  'search/results',
  'popular/results',
  'search/history',
  'auth/qr',
  'account/update',
  'cache/stats',
  'settings/state',
  'error',
  'toast',
]);

/**
 * Shallow structural validation for host messages. The host is the trusted
 * side; this only prevents malformed messages from crashing the webview.
 */
export function parseHostMessage(value: unknown): HostToWebviewMessage | null {
  if (!isRecord(value) || typeof value.type !== 'string' || !HOST_MESSAGE_TYPES.has(value.type)) {
    return null;
  }
  switch (value.type) {
    case 'state/snapshot':
      return isRecord(value.snapshot) &&
        isRecord(value.snapshot.queue) &&
        Array.isArray(value.snapshot.queue.items) &&
        isRecord(value.snapshot.playback) &&
        isRecord(value.snapshot.library)
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'queue/update':
      return isRecord(value.queue) && Array.isArray(value.queue.items)
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'playback/status':
      return isRecord(value.playback) && typeof value.playback.status === 'string'
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'playback/session':
      return isRecord(value.session) &&
        isShortString(value.session.trackId) &&
        isShortString(value.session.mediaUrl)
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'playback/stopped':
      return { type: 'playback/stopped' };
    case 'parts/update':
      return value.parts === null ||
        (isRecord(value.parts) &&
          isShortString(value.parts.trackId) &&
          Array.isArray(value.parts.items))
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'playback/seek':
      return isFiniteNumber(value.positionSeconds) && value.positionSeconds >= 0
        ? { type: 'playback/seek', positionSeconds: value.positionSeconds }
        : null;
    case 'lyrics/update':
      return value.lyrics === null || isRecord(value.lyrics)
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'library/update':
      return isRecord(value.library) && Array.isArray(value.library.collections)
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'library/detail':
      return value.detail === null ||
        (isRecord(value.detail) &&
          isShortString(value.detail.collectionId) &&
          Array.isArray(value.detail.items))
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'import/state': {
      if (!isRecord(value.state)) {
        return null;
      }
      const status = value.state.status;
      if (
        status !== 'idle' &&
        status !== 'running' &&
        status !== 'done' &&
        status !== 'cancelled' &&
        status !== 'failed'
      ) {
        return null;
      }
      if (
        !isFiniteNumber(value.state.processed) ||
        !isFiniteNumber(value.state.total) ||
        !isFiniteNumber(value.state.matched)
      ) {
        return null;
      }
      return {
        type: 'import/state',
        state: {
          status,
          processed: value.state.processed,
          total: value.state.total,
          matched: value.state.matched,
          ...(typeof value.state.collectionName === 'string'
            ? { collectionName: value.state.collectionName }
            : {}),
          ...(typeof value.state.message === 'string'
            ? { message: value.state.message }
            : {}),
        },
      };
    }
    case 'library/syncState': {
      if (!isRecord(value.state) || !isShortString(value.state.collectionId)) {
        return null;
      }
      const status = value.state.status;
      if (status !== 'syncing' && status !== 'done' && status !== 'failed') {
        return null;
      }
      return {
        type: 'library/syncState',
        state: {
          collectionId: value.state.collectionId,
          status,
          ...(typeof value.state.message === 'string'
            ? { message: value.state.message }
            : {}),
        },
      };
    }
    case 'sleepTimer/state': {
      if (!isRecord(value.state) || typeof value.state.active !== 'boolean') {
        return null;
      }
      if (!value.state.active) {
        return { type: 'sleepTimer/state', state: { active: false } };
      }
      if (!isFiniteNumber(value.state.endsAt)) {
        return null;
      }
      const action = value.state.action;
      if (action !== 'pause' && action !== 'stop') {
        return null;
      }
      return {
        type: 'sleepTimer/state',
        state: { active: true, endsAt: value.state.endsAt, action },
      };
    }
    case 'search/results':
      return isRecord(value.search) ? (value as unknown as HostToWebviewMessage) : null;
    case 'search/history':
      return Array.isArray(value.history) &&
        value.history.every((entry) => typeof entry === 'string')
        ? {
            type: 'search/history',
            history: value.history.slice(0, 50).map((entry) => entry.slice(0, 300)),
          }
        : null;
    case 'popular/results': {
      if (!isRecord(value.popular) || !Array.isArray(value.popular.items)) {
        return null;
      }
      return {
        type: 'popular/results',
        popular: {
          items: value.popular.items.slice(0, 200) as PopularView['items'],
          ...(typeof value.popular.error === 'string'
            ? { error: value.popular.error.slice(0, 300) }
            : {}),
        },
      };
    }
    case 'auth/qr': {
      if (!isRecord(value.qr)) {
        return null;
      }
      const svg = value.qr.svgDataUrl;
      if (
        typeof svg !== 'string' ||
        !svg.startsWith('data:image/svg+xml') ||
        svg.length > 200_000
      ) {
        return null;
      }
      const status = value.qr.status;
      if (
        status !== 'pending' &&
        status !== 'scanned' &&
        status !== 'confirmed' &&
        status !== 'expired' &&
        status !== 'error'
      ) {
        return null;
      }
      return {
        type: 'auth/qr',
        qr: {
          svgDataUrl: svg,
          status,
          message:
            typeof value.qr.message === 'string' ? value.qr.message.slice(0, 500) : '',
        },
      };
    }
    case 'account/update':
      return value.account === null || isRecord(value.account)
        ? (value as unknown as HostToWebviewMessage)
        : null;
    case 'cache/stats':
      return isRecord(value.stats) &&
        isFiniteNumber(value.stats.sizeBytes) &&
        isFiniteNumber(value.stats.limitBytes) &&
        isFiniteNumber(value.stats.count)
        ? {
            type: 'cache/stats',
            stats: {
              sizeBytes: value.stats.sizeBytes,
              limitBytes: value.stats.limitBytes,
              count: value.stats.count,
            },
          }
        : null;
    case 'settings/state': {
      if (!isRecord(value.settings) || !isRecord(value.settings.ffmpeg)) {
        return null;
      }
      const quality = value.settings.quality;
      if (quality !== 'auto' && quality !== 'hires' && quality !== 'k192' && quality !== 'k132') {
        return null;
      }
      const source = value.settings.ffmpeg.source;
      if (
        source !== undefined &&
        source !== 'configured' &&
        source !== 'path' &&
        source !== 'managed'
      ) {
        return null;
      }
      if (typeof value.settings.accentFromCover !== 'boolean') {
        return null;
      }
      if (typeof value.settings.preferWasmFfmpeg !== 'boolean') {
        return null;
      }
      if (!isFiniteNumber(value.settings.favoriteFolderId)) {
        return null;
      }
      const locale = value.settings.locale;
      if (locale !== 'zh-CN' && locale !== 'zh-TW' && locale !== 'en' && locale !== 'ja') {
        return null;
      }
      const localeSetting = value.settings.localeSetting;
      if (
        typeof localeSetting !== 'string' ||
        !(LOCALE_IDS as readonly string[]).includes(localeSetting)
      ) {
        return null;
      }
      const colorTheme = value.settings.colorTheme;
      if (
        typeof colorTheme !== 'string' ||
        !(COLOR_THEME_IDS as readonly string[]).includes(colorTheme)
      ) {
        return null;
      }
      if (
        typeof value.settings.statusBarControls !== 'boolean' ||
        typeof value.settings.statusBarTrack !== 'boolean' ||
        typeof value.settings.statusBarLyrics !== 'boolean'
      ) {
        return null;
      }
      return {
        type: 'settings/state',
        settings: {
          quality,
          accentFromCover: value.settings.accentFromCover,
          statusBarControls: value.settings.statusBarControls,
          statusBarTrack: value.settings.statusBarTrack,
          statusBarLyrics: value.settings.statusBarLyrics,
          colorTheme: colorTheme as ColorThemeId,
          preferWasmFfmpeg: value.settings.preferWasmFfmpeg,
          favoriteFolderId: value.settings.favoriteFolderId,
          locale,
          localeSetting: localeSetting as LocaleId,
          ffmpeg: {
            available: value.settings.ffmpeg.available === true,
            ...(source ? { source } : {}),
          },
        },
      };
    }
    case 'error':
      return typeof value.code === 'string' && typeof value.message === 'string'
        ? { type: 'error', code: value.code, message: value.message }
        : null;
    case 'toast':
      return typeof value.message === 'string'
        ? {
            type: 'toast',
            message: value.message,
            level:
              value.level === 'warn' || value.level === 'error' ? value.level : 'info',
          }
        : null;
    case 'comments/update': {
      if (
        !isRecord(value.comments) ||
        !isShortString(value.comments.trackId) ||
        !Array.isArray(value.comments.items)
      ) {
        return null;
      }
      const items: CommentItemView[] = [];
      for (const raw of value.comments.items.slice(0, 500)) {
        const item = parseCommentItemView(raw);
        if (item) {
          items.push(item);
        }
      }
      return {
        type: 'comments/update',
        comments: {
          trackId: value.comments.trackId,
          items,
          hasMore: value.comments.hasMore === true,
          loading: value.comments.loading === true,
          ...(typeof value.comments.cursor === 'string'
            ? { cursor: value.comments.cursor }
            : {}),
          ...(isFiniteNumber(value.comments.total) ? { total: value.comments.total } : {}),
          ...(typeof value.comments.error === 'string'
            ? { error: value.comments.error.slice(0, 300) }
            : {}),
        },
      };
    }
    case 'comments/replies': {
      if (
        !isRecord(value.replies) ||
        !isShortString(value.replies.root) ||
        !Array.isArray(value.replies.items) ||
        !isFiniteNumber(value.replies.page)
      ) {
        return null;
      }
      const items: CommentItemView[] = [];
      for (const raw of value.replies.items.slice(0, 500)) {
        const item = parseCommentItemView(raw);
        if (item) {
          items.push(item);
        }
      }
      return {
        type: 'comments/replies',
        replies: {
          root: value.replies.root,
          items,
          page: value.replies.page,
          hasMore: value.replies.hasMore === true,
          loading: value.replies.loading === true,
          ...(typeof value.replies.error === 'string'
            ? { error: value.replies.error.slice(0, 300) }
            : {}),
        },
      };
    }
    case 'comments/postState':
      return isRecord(value.state) && typeof value.state.sending === 'boolean'
        ? {
            type: 'comments/postState',
            state: {
              sending: value.state.sending,
              ...(typeof value.state.error === 'string'
                ? { error: value.state.error.slice(0, 300) }
                : {}),
            },
          }
        : null;
    default:
      return null;
  }
}
