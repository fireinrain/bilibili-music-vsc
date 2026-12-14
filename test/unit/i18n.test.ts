import { describe, expect, it } from 'vitest';
import { resolveLocale, translate } from '../../shared/i18n';

describe('resolveLocale', () => {
  it('maps VS Code languages to supported locales', () => {
    expect(resolveLocale('auto', 'zh-cn')).toBe('zh-CN');
    expect(resolveLocale('auto', 'zh-tw')).toBe('zh-TW');
    expect(resolveLocale('auto', 'zh-hk')).toBe('zh-TW');
    expect(resolveLocale('auto', 'ja')).toBe('ja');
    expect(resolveLocale('auto', 'en')).toBe('en');
    expect(resolveLocale('auto', 'de')).toBe('zh-CN');
  });

  it('honors an explicit setting', () => {
    expect(resolveLocale('ja', 'en')).toBe('ja');
    expect(resolveLocale('zh-TW', 'zh-cn')).toBe('zh-TW');
  });
});

describe('translate', () => {
  it('translates known strings and falls back to the source', () => {
    expect(translate('en', '播放')).toBe('Play');
    expect(translate('ja', '上一首')).toBe('前の曲');
    expect(translate('zh-TW', '播放')).toBe('播放');
    expect(translate('en', 'unknown text')).toBe('unknown text');
  });

  it('interpolates parameters', () => {
    expect(translate('en', '查看 {count} 条回复', { count: 3 })).toBe('View 3 replies');
    expect(translate('en', '查看 {count} 条回复')).toBe('View {count} replies');
  });
});
