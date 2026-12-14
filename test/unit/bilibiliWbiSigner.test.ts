import { describe, expect, it } from 'vitest';
import {
  buildMixinKey,
  extractWbiKey,
  signWbiQuery,
} from '../../src/providers/bilibili/bilibiliWbiSigner';

const IMG_KEY = '7cd084941338484aae1ad9425b84077c';
const SUB_KEY = '4932caff0ff746eab6f01bf08b70ac45';

describe('wbi signing', () => {
  it('extracts the key from an icon URL', () => {
    expect(extractWbiKey('https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png')).toBe(
      IMG_KEY,
    );
    expect(extractWbiKey('not a url')).toBe('');
  });

  it('builds a 32 character mixin key', () => {
    const mixin = buildMixinKey(IMG_KEY, SUB_KEY);
    expect(mixin).toHaveLength(32);
    expect(mixin).toBe(buildMixinKey(IMG_KEY, SUB_KEY));
  });

  it('sorts parameters, strips special characters and adds wts/w_rid', () => {
    const signed = signWbiQuery({ foo: "a!'()*b", bar: 2, baz: undefined }, IMG_KEY, SUB_KEY, 1700000000);
    expect(signed.foo).toBe('ab');
    expect(signed.bar).toBe('2');
    expect(signed.baz).toBeUndefined();
    expect(signed.wts).toBe('1700000000');
    expect(signed.w_rid).toMatch(/^[0-9a-f]{32}$/);
  });

  it('is deterministic for the same input', () => {
    const first = signWbiQuery({ keyword: '周杰伦', page: 1 }, IMG_KEY, SUB_KEY, 1700000000);
    const second = signWbiQuery({ page: 1, keyword: '周杰伦' }, IMG_KEY, SUB_KEY, 1700000000);
    expect(first).toEqual(second);
  });

  it('matches a fixed vector', () => {
    const signed = signWbiQuery({ keyword: 'test', page: 1 }, IMG_KEY, SUB_KEY, 1700000000);
    expect(signed.w_rid).toBe('6804c2fd0713c7de457d41ecddcf8919');
  });
});
