import { describe, expect, it } from 'vitest';
import { COLOR_THEMES, themeAccent } from '../../webview-ui/src/store/colorThemes';

describe('color themes', () => {
  it('has unique ids and a swatch for each theme', () => {
    const ids = COLOR_THEMES.map((theme) => theme.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('auto');
    expect(COLOR_THEMES.filter((theme) => theme.accent !== null).length).toBeGreaterThan(3);
  });

  it('resolves accent colors', () => {
    expect(themeAccent('auto')).toBeNull();
    expect(themeAccent('sakura')).toBe('#FB7299');
    expect(themeAccent('ocean')).toBe('#4EA6EA');
  });
});
