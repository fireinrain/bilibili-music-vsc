import type {
  AccountView,
  AuthQrView,
  LibraryDetailView,
  LibraryView,
  LyricsView,
  PlaybackStatusView,
  QueueView,
  SearchView,
  SessionView,
  SettingsStateView,
  ImportStateView,
  LibrarySyncStateView,
  PartsView,
  SleepTimerView,
  PopularView,
  CommentsView,
  CommentRepliesView,
  CommentPostStateView,
} from '../../../shared/protocol';

export type TabId = 'popular' | 'player' | 'search' | 'recent' | 'library' | 'settings';

export interface ToastView {
  message: string;
  level: 'info' | 'warn' | 'error';
}

export interface WebviewState {
  tab: TabId;
  queue: QueueView;
  playback: PlaybackStatusView;
  library: LibraryView;
  lyrics: LyricsView | null;
  session: SessionView | null;
  search: SearchView | null;
  auth: AuthQrView | null;
  account: AccountView | null;
  parts: PartsView | null;
  toast: ToastView | null;
  error: { code: string; message: string } | null;
  seekRequest: { positionSeconds: number; id: number } | null;
  accentFromCover: boolean;
  cacheStats: { sizeBytes: number; limitBytes: number; count: number } | null;
  libraryDetail: LibraryDetailView | null;
  settingsInfo: SettingsStateView | null;
  libraryFilter: string;
  importState: ImportStateView | null;
  librarySync: LibrarySyncStateView | null;
  sleepTimer: SleepTimerView | null;
  popular: PopularView | null;
  wasmBusy: boolean;
  comments: CommentsView | null;
  commentReplies: Record<string, CommentRepliesView>;
  commentPost: CommentPostStateView;
}

export const emptyQueue: QueueView = {
  items: [],
  currentIndex: null,
  currentItemId: null,
  mode: 'sequence',
};

export const initialPlayback: PlaybackStatusView = {
  status: 'idle',
  positionSeconds: 0,
  durationSeconds: null,
  volume: 0.7,
  muted: false,
  speed: 1,
};

export const initialState: WebviewState = {
  tab: 'player',
  queue: emptyQueue,
  playback: initialPlayback,
  library: { collections: [] },
  lyrics: null,
  session: null,
  search: null,
  auth: null,
  account: null,
  parts: null,
  toast: null,
  error: null,
  seekRequest: null,
  accentFromCover: true,
  cacheStats: null,
  libraryDetail: null,
  settingsInfo: null,
  libraryFilter: '',
  importState: null,
  librarySync: null,
  sleepTimer: null,
  popular: null,
  wasmBusy: false,
  comments: null,
  commentReplies: {},
  commentPost: { sending: false },
};
