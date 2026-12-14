// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { translateChunk } from '../../webview-ui/src/i18nHtml';
import { setLocale } from '../../webview-ui/src/i18n';

afterEach(() => {
  setLocale('zh-CN');
});

describe('translateChunk', () => {
  it('translates complete text nodes and attribute values', () => {
    setLocale('en');
    expect(translateChunk('>加入队列<')).toBe('>Add to queue<');
    expect(translateChunk('title="上一首"')).toBe('title="Previous"');
    expect(translateChunk('>没有匹配的分 P。<')).toBe('>No matching part.<');
  });

  it('leaves interpolations, partial sentences and markup alone', () => {
    setLocale('en');
    expect(translateChunk('>正在导入 <')).toBe('>正在导入 <');
    expect(translateChunk('>可用 · <')).toBe('>可用 · <');
    expect(translateChunk('<div class="flex">')).toBe('<div class="flex">');
  });

  it('keeps Simplified Chinese unchanged', () => {
    expect(translateChunk('>加入队列<')).toBe('>加入队列<');
  });

  it('translates to Traditional Chinese and Japanese', () => {
    setLocale('zh-TW');
    expect(translateChunk('>队列<')).toBe('>佇列<');
    setLocale('ja');
    expect(translateChunk('>上一首<')).toBe('>前の曲<');
  });
});
