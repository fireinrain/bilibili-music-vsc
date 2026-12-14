import { recentUnique } from '../domain/library';
import type {
  FavoriteCollection,
  PlayableItem,
  PlayHistoryEntry,
  SearchResultItem,
  SearchUserItem,
} from '../domain/models';
import type { PlayerView } from '../application/playerController';
import type { QueueView } from '../application/queueService';
import type {
  LibraryView as ProtocolLibraryView,
  PlaybackStatusView,
  QueueView as ProtocolQueueView,
  SearchUserView,
  SearchVideoView,
  TrackView,
} from '../../shared/protocol';

export interface TrackViewOptions {
  mapCoverUrl?: (url: string | undefined) => string | undefined;
}

export function toTrackView(item: PlayableItem, options: TrackViewOptions = {}): TrackView {
  const view: TrackView = {
    id: item.id,
    title: item.title,
    author: item.author,
    kind: item.kind,
  };
  if (item.songTitle) {
    view.songTitle = item.songTitle;
  }
  if (item.artist) {
    view.artist = item.artist;
  }
  const coverUrl = options.mapCoverUrl ? options.mapCoverUrl(item.coverUrl) : item.coverUrl;
  if (coverUrl) {
    view.coverUrl = coverUrl;
  }
  if (item.coverUrl && coverUrl && coverUrl !== item.coverUrl) {
    view.coverFallbackUrl = item.coverUrl;
  }
  if (item.durationSeconds !== undefined) {
    view.durationSeconds = item.durationSeconds;
  }
  if (item.pageTitle) {
    view.pageTitle = item.pageTitle;
  }
  if (item.bvid) {
    view.bvid = item.bvid;
  }
  view.aid = item.aid;
  return view;
}

export function toQueueView(queue: QueueView, options: TrackViewOptions = {}): ProtocolQueueView {
  return {
    items: queue.items.map((item) => toTrackView(item, options)),
    currentIndex: queue.currentIndex,
    currentItemId: queue.currentItem?.id ?? null,
    mode: queue.mode,
  };
}

export function toPlaybackStatusView(
  view: PlayerView,
  isFavorite = false,
): PlaybackStatusView {
  return {
    status: view.status,
    positionSeconds: view.positionSeconds,
    durationSeconds: view.durationSeconds,
    volume: view.volume,
    muted: view.muted,
    speed: view.speed,
    canSeek: view.canSeek,
    isFavorite,
    ...(view.errorMessage ? { errorMessage: view.errorMessage } : {}),
  };
}

export function toLibraryView(
  collections: readonly FavoriteCollection[],
  history: readonly PlayHistoryEntry[] = [],
): ProtocolLibraryView {
  const view: ProtocolLibraryView = {
    collections: collections.map((collection) => {
      const item: ProtocolLibraryView['collections'][number] = {
        id: collection.id,
        name: collection.name,
        kind: collection.kind,
        count: collection.items.length,
      };
      if (collection.remoteMediaId !== undefined) {
        item.remoteMediaId = collection.remoteMediaId;
      }
      if (collection.lastSyncedAt !== undefined) {
        item.lastSyncedAt = collection.lastSyncedAt;
      }
      return item;
    }),
  };

  const recent = recentUnique(history).slice(0, 50);
  if (recent.length > 0) {
    view.history = recent.map((entry) => {
      const item: NonNullable<ProtocolLibraryView['history']>[number] = {
        itemId: entry.itemId,
        title: entry.title,
        author: entry.author,
        playedAt: entry.playedAt,
      };
      if (entry.artist) {
        item.artist = entry.artist;
      }
      if (entry.bvid) {
        item.bvid = entry.bvid;
      }
      if (entry.aid !== undefined) {
        item.aid = entry.aid;
      }
      if (entry.page !== undefined) {
        item.page = entry.page;
      }
      if (entry.pageTitle) {
        item.pageTitle = entry.pageTitle;
      }
      if (entry.coverUrl) {
        item.coverUrl = entry.coverUrl;
      }
      return item;
    });
  }
  return view;
}

export function toSearchVideoView(item: SearchResultItem): SearchVideoView {
  const view: SearchVideoView = {
    aid: item.aid,
    bvid: item.bvid,
    title: item.title,
    author: item.author,
    durationText: item.durationText,
  };
  if (item.coverUrl) {
    view.coverUrl = item.coverUrl;
  }
  return view;
}

export function toSearchUserView(item: SearchUserItem): SearchUserView {
  const view: SearchUserView = {
    mid: item.mid,
    name: item.name,
    sign: item.sign,
  };
  if (item.avatarUrl) {
    view.avatarUrl = item.avatarUrl;
  }
  return view;
}
