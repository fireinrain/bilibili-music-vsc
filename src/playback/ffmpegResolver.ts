import { existsSync } from 'node:fs';
import * as path from 'node:path';

export type FfmpegSource = 'configured' | 'path' | 'managed';

export interface FfmpegLocation {
  path: string;
  source: FfmpegSource;
}

export interface FindFfmpegOptions {
  configuredPath?: string;
  pathValue?: string;
  exists?: (candidate: string) => boolean;
  platform?: NodeJS.Platform;
  pathSeparator?: string;
  /** Binary already downloaded into extension storage, if any. */
  managedPath?: string;
}

/**
 * Resolution order: explicit setting → PATH → managed download.
 * The managed binary is only used when a caller has already downloaded it.
 */
export function findFfmpeg(options: FindFfmpegOptions = {}): FfmpegLocation | null {
  const exists = options.exists ?? existsSync;
  const platform = options.platform ?? process.platform;

  const configured = options.configuredPath?.trim();
  if (configured) {
    return exists(configured) ? { path: configured, source: 'configured' } : null;
  }

  const pathValue = options.pathValue ?? process.env.PATH ?? '';
  const separator = options.pathSeparator ?? (platform === 'win32' ? ';' : ':');
  const pathApi = platform === 'win32' ? path.win32 : path.posix;
  const names = platform === 'win32' ? ['ffmpeg.exe', 'ffmpeg'] : ['ffmpeg'];
  const seen = new Set<string>();
  for (const directory of pathValue.split(separator)) {
    const trimmed = directory.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    for (const name of names) {
      const candidate = pathApi.join(trimmed, name);
      if (exists(candidate)) {
        return { path: candidate, source: 'path' };
      }
    }
  }

  const managed = options.managedPath?.trim();
  if (managed && exists(managed)) {
    return { path: managed, source: 'managed' };
  }
  return null;
}
