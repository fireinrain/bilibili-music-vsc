import type { ColorThemeId } from '../../../shared/protocol';

export interface ColorThemeOption {
  id: ColorThemeId;
  label: string;
  /** null means "follow the VS Code theme / cover accent". */
  accent: string | null;
}

export const COLOR_THEMES: readonly ColorThemeOption[] = [
  { id: 'auto', label: '跟随主题', accent: null },
  { id: 'sakura', label: '樱花', accent: '#FB7299' },
  { id: 'ocean', label: '海洋', accent: '#4EA6EA' },
  { id: 'forest', label: '森林', accent: '#57B36A' },
  { id: 'sunset', label: '日落', accent: '#F08A4B' },
  { id: 'violet', label: '紫罗兰', accent: '#A57BE8' },
];

export function themeAccent(id: ColorThemeId): string | null {
  return COLOR_THEMES.find((theme) => theme.id === id)?.accent ?? null;
}
