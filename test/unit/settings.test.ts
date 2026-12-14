import { describe, expect, it } from 'vitest';
import { readSettings, type ConfigReader } from '../../src/configuration/settings';

function reader(values: Record<string, unknown> = {}): ConfigReader {
  return {
    get<T>(key: string, defaultValue: T): T {
      return (values[key] as T | undefined) ?? defaultValue;
    },
  };
}

describe('readSettings', () => {
  it('returns defaults for an empty configuration', () => {
    const settings = readSettings(reader());
    expect(settings.defaultQuality).toBe('auto');
    expect(settings.volume).toBe(0.7);
    expect(settings.queueMode).toBe('sequence');
    expect(settings.cacheLimitMb).toBe(512);
    expect(settings.enableExperimentalBilibiliApi).toBe(false);
    expect(settings.statusBarControls).toBe(true);
    expect(settings.statusBarTrack).toBe(true);
    expect(settings.statusBarLyrics).toBe(false);
    expect(settings.colorTheme).toBe('auto');
    expect(settings.preferWasmFfmpeg).toBe(true);
    expect(settings.favoriteFolderId).toBe(0);
  });

  it('reads the WASM preference', () => {
    expect(readSettings(reader({ preferWasmFfmpeg: false })).preferWasmFfmpeg).toBe(false);
  });

  it('reads a valid color theme and falls back for unknown values', () => {
    expect(readSettings(reader({ colorTheme: 'ocean' })).colorTheme).toBe('ocean');
    expect(readSettings(reader({ colorTheme: 'neon' })).colorTheme).toBe('auto');
  });

  it('reads the interface locale', () => {
    expect(readSettings(reader()).locale).toBe('auto');
    expect(readSettings(reader({ locale: 'ja' })).locale).toBe('ja');
    expect(readSettings(reader({ locale: 'de' })).locale).toBe('auto');
  });

  it('reads status bar visibility', () => {
    const settings = readSettings(
      reader({
        'statusBar.showControls': false,
        'statusBar.showTrack': false,
        'statusBar.showLyrics': true,
      }),
    );
    expect(settings.statusBarControls).toBe(false);
    expect(settings.statusBarTrack).toBe(false);
    expect(settings.statusBarLyrics).toBe(true);
  });

  it('clamps numeric values', () => {
    const settings = readSettings(
      reader({ volume: 5, maxHistoryItems: 0, requestTimeoutMs: 1, cacheLimitMb: 99999 }),
    );
    expect(settings.volume).toBe(1);
    expect(settings.maxHistoryItems).toBe(1);
    expect(settings.requestTimeoutMs).toBe(1000);
    expect(settings.cacheLimitMb).toBe(4096);
  });

  it('falls back for invalid enum values', () => {
    const settings = readSettings(reader({ defaultQuality: 'ultra', repeatMode: 'loop' }));
    expect(settings.defaultQuality).toBe('auto');
    expect(settings.queueMode).toBe('sequence');
  });

  it('accepts valid enum values and trims strings', () => {
    const settings = readSettings(
      reader({
        defaultQuality: 'hires',
        repeatMode: 'shuffle',
        ffmpegPath: '  /usr/bin/ffmpeg  ',
      }),
    );
    expect(settings.defaultQuality).toBe('hires');
    expect(settings.queueMode).toBe('shuffle');
    expect(settings.ffmpegPath).toBe('/usr/bin/ffmpeg');
  });
});
