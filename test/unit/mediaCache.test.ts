import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DiskMediaCache } from '../../src/playback/mediaCache';

const directories: string[] = [];

async function tempDir(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'bm-cache-'));
  directories.push(directory);
  return directory;
}

afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

function clock(start = 1000): { now: () => number; advance: (ms: number) => void } {
  let value = start;
  return { now: () => value, advance: (ms) => (value += ms) };
}

async function writeEntry(
  cache: DiskMediaCache,
  key: string,
  content: string,
  mimeType?: string,
): Promise<void> {
  const writer = await cache.beginWrite(key, mimeType);
  writer.write(Buffer.from(content));
  await writer.commit();
}

describe('DiskMediaCache', () => {
  it('stores and looks up a complete entry', async () => {
    const directory = await tempDir();
    const cache = new DiskMediaCache({ directory, limitBytes: 1000 });
    await cache.initialize();

    await writeEntry(cache, 'track:1', 'audio-bytes', 'audio/mp4');
    const entry = cache.lookup('track:1');
    expect(entry).not.toBeNull();
    expect(entry?.sizeBytes).toBe(11);
    expect(entry?.mimeType).toBe('audio/mp4');
    expect(await readFile(entry?.filePath ?? '', 'utf8')).toBe('audio-bytes');
    expect(cache.count).toBe(1);
    expect(cache.sizeBytes).toBe(11);
  });

  it('persists across instances', async () => {
    const directory = await tempDir();
    const first = new DiskMediaCache({ directory, limitBytes: 1000 });
    await first.initialize();
    await writeEntry(first, 'track:1', 'abc');
    await first.dispose();

    const second = new DiskMediaCache({ directory, limitBytes: 1000 });
    await second.initialize();
    expect(second.lookup('track:1')?.sizeBytes).toBe(3);
  });

  it('evicts the least recently used entry', async () => {
    const directory = await tempDir();
    const time = clock();
    const cache = new DiskMediaCache({ directory, limitBytes: 10, now: time.now });
    await cache.initialize();

    await writeEntry(cache, 'a', '12345');
    time.advance(10);
    await writeEntry(cache, 'b', '12345');
    time.advance(10);
    expect(cache.lookup('a')).not.toBeNull();
    time.advance(10);
    await writeEntry(cache, 'c', '12345');

    expect(cache.lookup('b')).toBeNull();
    expect(cache.lookup('a')).not.toBeNull();
    expect(cache.lookup('c')).not.toBeNull();
    expect(cache.sizeBytes).toBeLessThanOrEqual(10);
  });

  it('drops aborted writes', async () => {
    const directory = await tempDir();
    const cache = new DiskMediaCache({ directory, limitBytes: 1000 });
    await cache.initialize();

    const writer = await cache.beginWrite('track:1', 'audio/mp4');
    writer.write(Buffer.from('partial'));
    await writer.abort();

    expect(cache.lookup('track:1')).toBeNull();
    expect(cache.count).toBe(0);
  });

  it('removes entries and respects a lowered limit', async () => {
    const directory = await tempDir();
    const time = clock();
    const cache = new DiskMediaCache({ directory, limitBytes: 1000, now: time.now });
    await cache.initialize();
    await writeEntry(cache, 'a', '12345');
    time.advance(1);
    await writeEntry(cache, 'b', '12345');

    await cache.setLimit(5);
    expect(cache.count).toBe(1);

    const remaining = cache.lookup('b') ?? cache.lookup('a');
    await cache.remove(remaining?.key ?? '');
    expect(cache.count).toBe(0);
  });

  it('clears every entry', async () => {
    const directory = await tempDir();
    const cache = new DiskMediaCache({ directory, limitBytes: 1000 });
    await cache.initialize();
    await writeEntry(cache, 'a', '123');
    await writeEntry(cache, 'b', '456');

    await cache.clear();
    expect(cache.count).toBe(0);
    expect(cache.sizeBytes).toBe(0);
    expect(cache.lookup('a')).toBeNull();
    expect(await readdir(directory)).toEqual([]);
  });

  it('cleans partial, orphan and corrupt files on initialize', async () => {
    const directory = await tempDir();
    await writeFile(join(directory, 'orphan.audio'), 'x');
    await writeFile(join(directory, 'stale.part'), 'x');
    await writeFile(join(directory, 'broken.json'), '{not json');

    const cache = new DiskMediaCache({ directory, limitBytes: 1000 });
    await cache.initialize();

    const names = await readdir(directory);
    expect(names).toEqual([]);
    expect(cache.count).toBe(0);
  });

  it('rejects metadata whose file size does not match', async () => {
    const directory = await tempDir();
    const first = new DiskMediaCache({ directory, limitBytes: 1000 });
    await first.initialize();
    await writeEntry(first, 'a', '12345');
    await first.dispose();

    const names = await readdir(directory);
    const audio = names.find((name) => name.endsWith('.audio'));
    if (!audio) {
      throw new Error('missing audio file');
    }
    await writeFile(join(directory, audio), 'x');

    const second = new DiskMediaCache({ directory, limitBytes: 1000 });
    await second.initialize();
    expect(second.count).toBe(0);
  });
});
