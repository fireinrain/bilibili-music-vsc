import { createHash } from 'node:crypto';
import { createWriteStream, type WriteStream } from 'node:fs';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface MediaCacheEntry {
  key: string;
  filePath: string;
  mimeType?: string;
  sizeBytes: number;
  lastAccess: number;
}

export interface MediaCacheWriter {
  write(chunk: Buffer): boolean;
  commit(): Promise<void>;
  abort(): Promise<void>;
}

export interface MediaCachePort {
  lookup(key: string): MediaCacheEntry | null;
  touch(key: string): void;
  beginWrite(key: string, mimeType?: string): Promise<MediaCacheWriter>;
  remove(key: string): Promise<void>;
}

interface CacheMetadata {
  key: string;
  mimeType?: string;
  sizeBytes: number;
  createdAt: number;
  lastAccess: number;
}

export interface DiskMediaCacheOptions {
  directory: string;
  limitBytes: number;
  now?: () => number;
}

/**
 * On-disk LRU cache for complete audio responses. Files are named by a hash of
 * the cache key, with a JSON sidecar carrying metadata. Incomplete downloads use
 * a `.part` suffix and are never served.
 */
export class DiskMediaCache implements MediaCachePort {
  private readonly directory: string;
  private readonly now: () => number;
  private readonly entries = new Map<string, MediaCacheEntry>();
  private readonly dirty = new Set<string>();
  private limitBytes: number;
  private totalBytes = 0;
  private initialized = false;

  constructor(options: DiskMediaCacheOptions) {
    this.directory = options.directory;
    this.limitBytes = Math.max(0, options.limitBytes);
    this.now = options.now ?? (() => Date.now());
  }

  get count(): number {
    return this.entries.size;
  }

  get sizeBytes(): number {
    return this.totalBytes;
  }

  get stats(): { sizeBytes: number; limitBytes: number; count: number } {
    return { sizeBytes: this.totalBytes, limitBytes: this.limitBytes, count: this.entries.size };
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    await mkdir(this.directory, { recursive: true });

    const names = await readdir(this.directory);
    const audioFiles = new Set(names.filter((name) => name.endsWith('.audio')));
    for (const name of names) {
      if (name.endsWith('.part')) {
        await rm(join(this.directory, name), { force: true });
        continue;
      }
      if (!name.endsWith('.json')) {
        continue;
      }
      const metadataPath = join(this.directory, name);
      const metadata = await this.readMetadata(metadataPath);
      const audioName = name.replace(/\.json$/, '.audio');
      if (!metadata || !audioFiles.has(audioName)) {
        await rm(metadataPath, { force: true });
        continue;
      }
      const filePath = join(this.directory, audioName);
      try {
        const info = await stat(filePath);
        if (info.size !== metadata.sizeBytes || info.size === 0) {
          await rm(filePath, { force: true });
          await rm(metadataPath, { force: true });
          continue;
        }
      } catch {
        await rm(metadataPath, { force: true });
        continue;
      }
      audioFiles.delete(audioName);
      this.entries.set(metadata.key, {
        key: metadata.key,
        filePath,
        ...(metadata.mimeType ? { mimeType: metadata.mimeType } : {}),
        sizeBytes: metadata.sizeBytes,
        lastAccess: metadata.lastAccess,
      });
      this.totalBytes += metadata.sizeBytes;
    }

    // Remove audio files that have no sidecar.
    for (const orphan of audioFiles) {
      await rm(join(this.directory, orphan), { force: true });
    }

    await this.evict();
  }

  lookup(key: string): MediaCacheEntry | null {
    const entry = this.entries.get(key);
    if (!entry) {
      return null;
    }
    this.touch(key);
    return { ...entry };
  }

  touch(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) {
      return;
    }
    entry.lastAccess = this.now();
    this.dirty.add(key);
  }

  async beginWrite(key: string, mimeType?: string): Promise<MediaCacheWriter> {
    await mkdir(this.directory, { recursive: true });
    await this.remove(key);

    const base = this.baseName(key);
    const partPath = join(this.directory, `${base}.part`);
    const filePath = join(this.directory, `${base}.audio`);
    const stream = createWriteStream(partPath, { flags: 'w' });
    let settled = false;

    return {
      write: (chunk: Buffer): boolean => {
        if (settled) {
          return false;
        }
        return stream.write(chunk);
      },
      commit: async (): Promise<void> => {
        if (settled) {
          return;
        }
        settled = true;
        await finishStream(stream);
        const info = await stat(partPath);
        if (info.size === 0) {
          await rm(partPath, { force: true });
          return;
        }
        await rename(partPath, filePath);
        const metadata: CacheMetadata = {
          key,
          ...(mimeType ? { mimeType } : {}),
          sizeBytes: info.size,
          createdAt: this.now(),
          lastAccess: this.now(),
        };
        await writeFile(this.metadataPath(base), JSON.stringify(metadata));
        this.entries.set(key, {
          key,
          filePath,
          ...(mimeType ? { mimeType } : {}),
          sizeBytes: info.size,
          lastAccess: metadata.lastAccess,
        });
        this.totalBytes += info.size;
        await this.evict();
      },
      abort: async (): Promise<void> => {
        if (settled) {
          return;
        }
        settled = true;
        stream.destroy();
        await rm(partPath, { force: true });
      },
    };
  }

  async remove(key: string): Promise<void> {
    const entry = this.entries.get(key);
    if (!entry) {
      return;
    }
    this.entries.delete(key);
    this.dirty.delete(key);
    this.totalBytes -= entry.sizeBytes;
    await rm(entry.filePath, { force: true });
    await rm(this.metadataPath(this.baseName(key)), { force: true });
  }

  async setLimit(limitBytes: number): Promise<void> {
    this.limitBytes = Math.max(0, limitBytes);
    await this.evict();
  }

  async clear(): Promise<void> {
    for (const entry of [...this.entries.values()]) {
      await rm(entry.filePath, { force: true });
      await rm(this.metadataPath(this.baseName(entry.key)), { force: true });
    }
    this.entries.clear();
    this.dirty.clear();
    this.totalBytes = 0;
  }

  async dispose(): Promise<void> {
    for (const key of this.dirty) {
      const entry = this.entries.get(key);
      if (!entry) {
        continue;
      }
      const metadata: CacheMetadata = {
        key,
        ...(entry.mimeType ? { mimeType: entry.mimeType } : {}),
        sizeBytes: entry.sizeBytes,
        createdAt: entry.lastAccess,
        lastAccess: entry.lastAccess,
      };
      await writeFile(
        this.metadataPath(this.baseName(key)),
        JSON.stringify(metadata),
      ).catch(() => undefined);
    }
    this.dirty.clear();
  }

  private async evict(): Promise<void> {
    while (this.totalBytes > this.limitBytes && this.entries.size > 0) {
      let oldest: MediaCacheEntry | null = null;
      for (const entry of this.entries.values()) {
        if (!oldest || entry.lastAccess < oldest.lastAccess) {
          oldest = entry;
        }
      }
      if (!oldest) {
        return;
      }
      await this.remove(oldest.key);
    }
  }

  private async readMetadata(path: string): Promise<CacheMetadata | null> {
    try {
      const value: unknown = JSON.parse(await readFile(path, 'utf8'));
      if (typeof value !== 'object' || value === null) {
        return null;
      }
      const record = value as Record<string, unknown>;
      if (
        typeof record.key !== 'string' ||
        !record.key ||
        typeof record.sizeBytes !== 'number' ||
        !Number.isFinite(record.sizeBytes) ||
        record.sizeBytes <= 0 ||
        typeof record.lastAccess !== 'number'
      ) {
        return null;
      }
      const metadata: CacheMetadata = {
        key: record.key,
        sizeBytes: Math.floor(record.sizeBytes),
        createdAt: typeof record.createdAt === 'number' ? record.createdAt : 0,
        lastAccess: record.lastAccess,
      };
      if (typeof record.mimeType === 'string' && record.mimeType) {
        metadata.mimeType = record.mimeType.slice(0, 100);
      }
      return metadata;
    } catch {
      return null;
    }
  }

  private baseName(key: string): string {
    return createHash('sha256').update(key).digest('hex').slice(0, 32);
  }

  private metadataPath(base: string): string {
    return join(this.directory, `${base}.json`);
  }
}

function finishStream(stream: WriteStream): Promise<void> {
  return new Promise((resolve, reject) => {
    stream.once('error', reject);
    stream.end(() => {
      stream.off('error', reject);
      resolve();
    });
  });
}

/** Reads a cached file with Node streams (exported for the gateway). */
export function openCachedFile(entry: MediaCacheEntry, start?: number, end?: number) {
  return createReadStream(entry.filePath, {
    ...(start !== undefined ? { start } : {}),
    ...(end !== undefined ? { end } : {}),
  });
}
