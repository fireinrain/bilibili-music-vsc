import type {
  AudioQualityPreference,
  AudioTrackDescriptor,
  MediaInput,
  SearchResultItem,
  SearchUserItem,
  SubtitleTrack,
  VideoMetadata,
  VideoPage,
} from '../domain/models';

export interface SearchPage<T> {
  items: T[];
  page: number;
  hasMore: boolean;
}

export interface FavoriteFolder {
  mediaId: number;
  title: string;
  itemCount: number;
  isDefault?: boolean;
}

export interface MediaProvider {
  readonly id: string;
  resolveVideo(input: MediaInput, signal?: AbortSignal): Promise<VideoMetadata>;
  resolveAudioTracks(
    video: VideoMetadata,
    page: VideoPage,
    preference: AudioQualityPreference,
    signal?: AbortSignal,
  ): Promise<AudioTrackDescriptor[]>;
  resolveSubtitles?(
    video: VideoMetadata,
    page: VideoPage,
    signal?: AbortSignal,
  ): Promise<SubtitleTrack[]>;
  searchVideos?(query: string, page: number, signal?: AbortSignal): Promise<SearchPage<SearchResultItem>>;
  searchUsers?(query: string, page: number, signal?: AbortSignal): Promise<SearchPage<SearchUserItem>>;
  suggest?(term: string, signal?: AbortSignal): Promise<string[]>;
  favoriteFolders?(userMid: number, signal?: AbortSignal): Promise<FavoriteFolder[]>;
  favoriteItems?(
    mediaId: number,
    page: number,
    signal?: AbortSignal,
  ): Promise<SearchPage<SearchResultItem>>;
  dealFavoriteResource?(
    mediaId: number,
    aid: number,
    add: boolean,
    csrfToken: string,
    signal?: AbortSignal,
  ): Promise<void>;
  musicRanking?(signal?: AbortSignal): Promise<SearchResultItem[]>;
}
