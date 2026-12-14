import { html as htmHtml } from 'htm/preact';
import { t } from './i18n';

/**
 * Translates text nodes and attribute values inside htm template chunks.
 * Only complete segments that exist in the catalog are replaced, so markup,
 * interpolations and untranslated text are left untouched.
 */
export function translateChunk(chunk: string): string {
  return chunk
    .replace(/>([^<]+)</g, (_match, text: string) => `>${translateSegment(text)}<`)
    .replace(
      /([a-zA-Z-]+)="([^"]*)"/g,
      (_match, name: string, value: string) => `${name}="${translateSegment(value)}"`,
    );
}

function translateSegment(segment: string): string {
  const leading = /^\s*/.exec(segment)?.[0] ?? '';
  const trailing = /\s*$/.exec(segment)?.[0] ?? '';
  const core = segment.slice(leading.length, segment.length - trailing.length);
  if (!core) {
    return segment;
  }
  const translated = t(core);
  return translated === core ? segment : `${leading}${translated}${trailing}`;
}

/** Drop-in replacement for `html` from `htm/preact` with catalog translation. */
export function html(strings: TemplateStringsArray, ...values: unknown[]) {
  const translated = strings.map(translateChunk);
  const template = translated as unknown as TemplateStringsArray;
  Object.defineProperty(template, 'raw', {
    value: strings.raw.map(translateChunk),
    enumerable: false,
  });
  return htmHtml(template, ...values);
}
