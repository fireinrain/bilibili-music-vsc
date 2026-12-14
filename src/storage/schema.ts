import type { FavoriteCollection, PlayHistoryEntry, PlayableItem, QueueMode } from '../domain/models';

export const PLAYER_STATE_SCHEMA_VERSION = 1 as const;

export const PLAYER_STATE_STORAGE_KEY = 'bilibiliAudio.playerState';

export interface PersistedPlayerState {
  schemaVersion: typeof PLAYER_STATE_SCHEMA_VERSION;
  queue: PlayableItem[];
  currentIndex: number | null;
  queueMode: QueueMode;
  volume: number;
  muted: boolean;
  speed: number;
  favorites: FavoriteCollection[];
  history: PlayHistoryEntry[];
}

export const PLAYER_STATE_LIMITS = {
  queueItems: 500,
  favorites: 100,
  favoriteItems: 1000,
  history: 1000,
  shortText: 300,
  longText: 2000,
} as const;

export function defaultPlayerState(): PersistedPlayerState {
  return {
    schemaVersion: PLAYER_STATE_SCHEMA_VERSION,
    queue: [],
    currentIndex: null,
    queueMode: 'sequence',
    volume: 0.7,
    muted: false,
    speed: 1,
    favorites: [],
    history: [],
  };
}
