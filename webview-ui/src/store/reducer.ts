import type {
  HostToWebviewMessage,
  SearchUserView,
  SearchVideoView,
} from '../../../shared/protocol';
import type { TabId, WebviewState } from './state';

export type WebviewAction =
  | { type: 'host/message'; message: HostToWebviewMessage }
  | { type: 'ui/tab'; tab: TabId }
  | { type: 'ui/dismissToast' }
  | { type: 'ui/closeAuth' }
  | { type: 'ui/libraryFilter'; value: string }
  | { type: 'ui/dismissImport' }
  | { type: 'ui/wasmBusy'; value: boolean }
  | { type: 'ui/closeComments' }
  | { type: 'ui/clearError' };

export function reducer(state: WebviewState, action: WebviewAction): WebviewState {
  switch (action.type) {
    case 'host/message':
      return applyHostMessage(state, action.message);
    case 'ui/tab':
      return { ...state, tab: action.tab };
    case 'ui/dismissToast':
      return { ...state, toast: null };
    case 'ui/closeAuth':
      return { ...state, auth: null };
    case 'ui/libraryFilter':
      return { ...state, libraryFilter: action.value };
    case 'ui/dismissImport':
      return { ...state, importState: null };
    case 'ui/wasmBusy':
      return { ...state, wasmBusy: action.value };
    case 'ui/closeComments':
      return { ...state, comments: null, commentReplies: {}, commentPost: { sending: false } };
    case 'ui/clearError':
      return { ...state, error: null };
    default:
      return state;
  }
}

function applyHostMessage(state: WebviewState, message: HostToWebviewMessage): WebviewState {
  switch (message.type) {
    case 'state/snapshot': {
      const comments =
        state.comments &&
        state.comments.trackId !== (message.snapshot.queue.currentItemId ?? '')
          ? null
          : state.comments;
      return {
        ...state,
        queue: message.snapshot.queue,
        playback: message.snapshot.playback,
        library: message.snapshot.library,
        lyrics: message.snapshot.lyrics,
        account: message.snapshot.account,
        accentFromCover: message.snapshot.accentFromCover ?? state.accentFromCover,
        comments,
        ...(comments ? {} : { commentReplies: {} }),
      };
    }
    case 'queue/update': {
      const comments =
        state.comments && state.comments.trackId !== (message.queue.currentItemId ?? '')
          ? null
          : state.comments;
      return {
        ...state,
        queue: message.queue,
        comments,
        ...(comments ? {} : { commentReplies: {} }),
      };
    }
    case 'playback/status':
      return { ...state, playback: message.playback };
    case 'playback/session':
      return { ...state, session: message.session };
    case 'playback/seek':
      return {
        ...state,
        seekRequest: {
          positionSeconds: message.positionSeconds,
          id: (state.seekRequest?.id ?? 0) + 1,
        },
      };
    case 'playback/stopped':
      return {
        ...state,
        session: null,
        playback: {
          ...state.playback,
          status: 'idle',
          positionSeconds: 0,
          durationSeconds: null,
        },
      };
    case 'parts/update':
      return { ...state, parts: message.parts };
    case 'lyrics/update':
      return { ...state, lyrics: message.lyrics };
    case 'library/update':
      return {
        ...state,
        library: message.library,
        libraryDetail:
          state.libraryDetail &&
          message.library.collections.some(
            (collection) => collection.id === state.libraryDetail?.collectionId,
          )
            ? state.libraryDetail
            : null,
      };
    case 'library/detail':
      return { ...state, libraryDetail: message.detail };
    case 'import/state':
      return { ...state, importState: message.state.status === 'idle' ? null : message.state };
    case 'library/syncState':
      return { ...state, librarySync: message.state };
    case 'sleepTimer/state':
      return { ...state, sleepTimer: message.state.active ? message.state : null };
    case 'search/results': {
      const incoming = message.search;
      const current = state.search;
      const sameQuery =
        current !== null &&
        current.query === incoming.query &&
        current.resultType === incoming.resultType &&
        incoming.page > current.page;
      if (!sameQuery) {
        return { ...state, search: incoming };
      }
      return {
        ...state,
        search: {
          ...incoming,
          videos: mergeVideos(current.videos, incoming.videos),
          users: mergeUsers(current.users, incoming.users),
        },
      };
    }
    case 'popular/results':
      return { ...state, popular: message.popular };
    case 'search/history':
      return {
        ...state,
        search: state.search
          ? { ...state.search, history: message.history }
          : {
              query: '',
              resultType: 'video',
              page: 1,
              hasMore: false,
              history: message.history,
            },
      };
    case 'auth/qr':
      return {
        ...state,
        auth: message.qr.status === 'confirmed' ? null : message.qr,
      };
    case 'account/update':
      return { ...state, account: message.account };
    case 'cache/stats':
      return { ...state, cacheStats: message.stats };
    case 'settings/state':
      return {
        ...state,
        settingsInfo: message.settings,
        accentFromCover: message.settings.accentFromCover,
      };
    case 'error':
      return { ...state, error: { code: message.code, message: message.message } };
    case 'comments/update':
      return { ...state, comments: message.comments };
    case 'comments/replies':
      return {
        ...state,
        commentReplies: {
          ...state.commentReplies,
          [message.replies.root]: message.replies,
        },
      };
    case 'comments/postState':
      return { ...state, commentPost: message.state };
    case 'toast':
      return { ...state, toast: { message: message.message, level: message.level } };
    default:
      return state;
  }
}

function mergeVideos(
  existing: SearchVideoView[] | undefined,
  incoming: SearchVideoView[] | undefined,
): SearchVideoView[] | undefined {
  if (!incoming) {
    return existing;
  }
  const merged = new Map<string, SearchVideoView>();
  for (const item of [...(existing ?? []), ...incoming]) {
    merged.set(item.bvid || String(item.aid), item);
  }
  return [...merged.values()];
}

function mergeUsers(
  existing: SearchUserView[] | undefined,
  incoming: SearchUserView[] | undefined,
): SearchUserView[] | undefined {
  if (!incoming) {
    return existing;
  }
  const merged = new Map<string, SearchUserView>();
  for (const item of [...(existing ?? []), ...incoming]) {
    merged.set(String(item.mid), item);
  }
  return [...merged.values()];
}
