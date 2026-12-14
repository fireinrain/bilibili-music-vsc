import { translate, type ResolvedLocale } from '../../shared/i18n';

let current: ResolvedLocale = 'zh-CN';

export function setLocale(locale: ResolvedLocale): void {
  current = locale;
}

export function currentLocale(): ResolvedLocale {
  return current;
}

export function t(text: string, params?: Record<string, string | number>): string {
  return translate(current, text, params);
}
