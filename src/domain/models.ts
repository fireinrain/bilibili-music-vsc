export type CollectionKind = 'music' | 'spoken';

export type MediaInputKind = 'bvid' | 'avid' | 'url';

export interface MediaInput {
  kind: MediaInputKind;
  value: string;
  page?: number;
  canonicalUrl?: string;
}

export interface VideoPage {
  pageNumber: number;
  cid: number;
  title: string;
  durationSeconds?: number;
}

export interface SubtitleTrack {
  id: string;
  language: string;
  label: string;
  url: string;
}

export interface VideoMetadata {
  providerId: string;
  aid: number;
  bvid: string;
  title: string;
  coverUrl?: string;
  uploaderName: string;
  uploaderMid?: number;
  durationSeconds?: number;
  pages: VideoPage[];
  canonicalUrl: string;
}

export type AudioQualityPreference = 'auto' | 'hires' | 'k192' | 'k132';

export interface AudioQualityOption {
  qualityId: number;
  bandwidth?: number;
  label: string;
  isSelected: boolean;
}

export interface AudioTrackDescriptor {
  id: string;
  qualityId: number;
  qualityLabel: string;
  codec: string;
  container: string;
  bandwidth?: number;
  mimeType?: string;
  /** Host-only value. Never send to the webview or persist. */
  sourceUrl: string;
  backupUrls: string[];
  expiresAt?: number;
  requiresTranscode: boolean;
}

export interface PlayableItem {
  id: string;
  aid: number;
  bvid: string;
  cid?: number;
  page?: number;
  pageTitle?: string;
  title: string;
  songTitle?: string;
  artist?: string;
  author: string;
  coverUrl?: string;
  kind: CollectionKind;
  durationSeconds?: number;
  canonicalUrl: string;
  addedAt: number;
}

export type QueueMode = 'sequence' | 'singleRepeat' | 'shuffle';

export function toggleShuffleMode(mode: QueueMode): QueueMode {
  return mode === 'shuffle' ? 'sequence' : 'shuffle';
}

export function toggleRepeatMode(mode: QueueMode): QueueMode {
  return mode === 'singleRepeat' ? 'sequence' : 'singleRepeat';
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

export interface PlayHistoryEntry {
  itemId: string;
  title: string;
  artist?: string;
  author: string;
  playedAt: number;
  completed: boolean;
  positionSeconds?: number;
  bvid?: string;
  aid?: number;
  page?: number;
  pageTitle?: string;
  coverUrl?: string;
}

export interface FavoriteCollection {
  id: string;
  name: string;
  kind: CollectionKind;
  remoteMediaId?: number;
  items: PlayableItem[];
  createdAt: number;
  updatedAt: number;
  lastSyncedAt?: number;
}

export interface SearchResultItem {
  aid: number;
  bvid: string;
  typeId: number;
  title: string;
  author: string;
  coverUrl?: string;
  durationText: string;
  playCountText: string;
  publishTimeText: string;
  tagText: string;
  /** Unix seconds at which the item was added to a favorite folder. */
  favoriteTime?: number;
}

export interface SearchUserItem {
  mid: number;
  name: string;
  avatarUrl?: string;
  fansText: string;
  videosText: string;
  sign: string;
}

export interface CommentItem {
  rpid: string;
  author: string;
  avatarUrl?: string;
  content: string;
  likeCount: number;
  replyCount: number;
  createdAt: number;
}

export interface CommentPage {
  items: CommentItem[];
  cursor?: string;
  hasMore: boolean;
  total?: number;
}

export interface PlayerSnapshot {
  status: PlaybackStatus;
  queue: readonly PlayableItem[];
  currentIndex: number | null;
  currentItem: PlayableItem | null;
  queueMode: QueueMode;
  volume: number;
  muted: boolean;
  speed: number;
  positionSeconds: number;
  durationSeconds?: number;
}
