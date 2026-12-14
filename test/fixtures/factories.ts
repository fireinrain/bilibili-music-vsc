import type { PlayableItem } from '../../src/domain/models';

let counter = 0;

export function makeItem(overrides: Partial<PlayableItem> = {}): PlayableItem {
  counter += 1;
  const id = overrides.id ?? `item-${counter}`;
  return {
    id,
    aid: overrides.aid ?? counter,
    bvid: overrides.bvid ?? `BV${counter}`,
    title: overrides.title ?? `Track ${counter}`,
    author: overrides.author ?? 'Uploader',
    kind: overrides.kind ?? 'music',
    canonicalUrl: overrides.canonicalUrl ?? `https://www.bilibili.com/video/BV${counter}`,
    addedAt: overrides.addedAt ?? counter,
    ...overrides,
  };
}

/** Deterministic PRNG for shuffle tests. */
export function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
