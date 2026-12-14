import type { AudioQualityPreference, QueueMode } from '../domain/models';
import { clamp } from '../storage/validation';
import { COLOR_THEME_IDS, type ColorThemeId } from '../../shared/protocol';
import { LOCALE_IDS, type LocaleId } from '../../shared/i18n';

export const SETTINGS_SECTION = 'bilibiliAudio';

export interface ExtensionSettings {
  ffmpegPath: string;
  defaultQuality: AudioQualityPreference;
  volume: number;
  queueMode: QueueMode;
  keepPlayingWhenHidden: boolean;
  autoPlayAfterAdd: boolean;
  maxHistoryItems: number;
  requestTimeoutMs: number;
  enableExperimentalBilibiliApi: boolean;
  accentFromCover: boolean;
  cacheLimitMb: number;
  lyricOffsetMs: number;
  statusBarControls: boolean;
  statusBarTrack: boolean;
  statusBarLyrics: boolean;
  colorTheme: ColorThemeId;
  preferWasmFfmpeg: boolean;
  favoriteFolderId: number;
  locale: LocaleId;
}

export interface ConfigReader {
  get<T>(key: string, defaultValue: T): T;
}

const QUALITY_VALUES: readonly AudioQualityPreference[] = ['auto', 'hires', 'k192', 'k132'];
const QUEUE_MODE_VALUES: readonly QueueMode[] = ['sequence', 'singleRepeat', 'shuffle'];

function readEnum<T extends string>(
  reader: ConfigReader,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = reader.get<string>(key, fallback);
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function readSettings(reader: ConfigReader): ExtensionSettings {
  return {
    ffmpegPath: reader.get<string>('ffmpegPath', '').trim(),
    defaultQuality: readEnum(reader, 'defaultQuality', QUALITY_VALUES, 'auto'),
    volume: clamp(reader.get<number>('volume', 0.7), 0, 1),
    queueMode: readEnum(reader, 'repeatMode', QUEUE_MODE_VALUES, 'sequence'),
    keepPlayingWhenHidden: reader.get<boolean>('keepPlayingWhenHidden', true),
    autoPlayAfterAdd: reader.get<boolean>('autoPlayAfterAdd', false),
    maxHistoryItems: Math.round(clamp(reader.get<number>('maxHistoryItems', 200), 1, 1000)),
    requestTimeoutMs: Math.round(clamp(reader.get<number>('requestTimeoutMs', 15000), 1000, 60000)),
    enableExperimentalBilibiliApi: reader.get<boolean>('enableExperimentalBilibiliApi', false),
    accentFromCover: reader.get<boolean>('accentFromCover', true),
    cacheLimitMb: Math.round(clamp(reader.get<number>('cacheLimitMb', 512), 64, 4096)),
    lyricOffsetMs: Math.round(clamp(reader.get<number>('lyricOffsetMs', 0), -30000, 30000)),
    statusBarControls: reader.get<boolean>('statusBar.showControls', true),
    statusBarTrack: reader.get<boolean>('statusBar.showTrack', true),
    statusBarLyrics: reader.get<boolean>('statusBar.showLyrics', false),
    colorTheme: readColorTheme(reader),
    preferWasmFfmpeg: reader.get<boolean>('preferWasmFfmpeg', true),
    favoriteFolderId: Math.max(0, Math.round(reader.get<number>('favoriteFolderId', 0))),
    locale: readLocale(reader),
  };
}

function readLocale(reader: ConfigReader): LocaleId {
  const value = reader.get<string>('locale', 'auto');
  for (const id of LOCALE_IDS) {
    if (id === value) {
      return id;
    }
  }
  return 'auto';
}

function readColorTheme(reader: ConfigReader): ColorThemeId {
  const value = reader.get<string>('colorTheme', 'auto');
  for (const id of COLOR_THEME_IDS) {
    if (id === value) {
      return id;
    }
  }
  return 'auto';
}
