import { html } from '../i18nHtml';
import { useEffect, useRef, useState } from 'preact/hooks';
import { activeLyricIndex, parseLrc } from '../../../shared/lyrics';
import type { LyricsView } from '../../../shared/protocol';
import { IconButton } from './common';

export function LyricsPanel(props: {
  lyrics: LyricsView | null;
  positionSeconds: number;
  onOffset?: (deltaMs: number) => void;
}) {
  const [showTranslation, setShowTranslation] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const lyrics = props.lyrics;
  const parsed = lyrics ? parseLrc(lyrics.lines) : [];
  const active = lyrics
    ? activeLyricIndex(parsed, props.positionSeconds + lyrics.offsetMs / 1000)
    : -1;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || active < 0) {
      return;
    }

    const center = (): void => {
      const current = containerRef.current;
      if (!current) {
        return;
      }
      const element = current.querySelector<HTMLElement>(`[data-lyric-index="${active}"]`);
      if (!element) {
        return;
      }
      const containerRect = current.getBoundingClientRect();
      const elementRect = element.getBoundingClientRect();
      const delta =
        elementRect.top - containerRect.top - containerRect.height / 2 + elementRect.height / 2;
      if (Math.abs(delta) > 1) {
        current.scrollTop = Math.max(0, Math.round(current.scrollTop + delta));
      }
    };

    center();
    // Re-center after the active line's font-size transition settles.
    const timer = setTimeout(center, 220);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(() => center());
      observer.observe(container);
    }

    return () => {
      clearTimeout(timer);
      observer?.disconnect();
    };
  }, [active]);

  if (!lyrics || lyrics.lines.length === 0) {
    return html`<p class="m-0 text-[11px] text-muted">暂无歌词</p>`;
  }

  return html`<section class="flex flex-col">
    <header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
      <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">歌词</h2>
      <div class="flex flex-wrap items-center gap-1">
        ${props.onOffset
          ? html`<${IconButton}
              icon="chevronLeft"
              title="歌词提前 0.5 秒"
              onClick=${() => props.onOffset?.(-500)}
            />`
          : null}
        <span class="text-[11px] text-muted"
          >${lyrics.offsetMs === 0
            ? '0s'
            : `${lyrics.offsetMs > 0 ? '+' : ''}${(lyrics.offsetMs / 1000).toFixed(1)}s`}</span
        >
        ${props.onOffset
          ? html`<${IconButton}
              icon="chevronRight"
              title="歌词延后 0.5 秒"
              onClick=${() => props.onOffset?.(500)}
            />`
          : null}
        ${props.onOffset && lyrics.offsetMs !== 0
          ? html`<${IconButton}
              icon="refresh"
              title="重置歌词偏移"
              onClick=${() => props.onOffset?.(-lyrics.offsetMs)}
            />`
          : null}
        ${lyrics.translatedLines?.length
          ? html`<button
              type="button"
              class="cursor-pointer border-0 bg-transparent px-0.5 text-[11px] text-muted hover:text-fg hover:underline"
              aria-pressed=${showTranslation}
              onClick=${() => setShowTranslation((value) => !value)}
            >
              ${showTranslation ? '隐藏翻译' : '显示翻译'}
            </button>`
          : null}
      </div>
    </header>

    <div
      class="relative flex h-40 shrink-0 flex-col gap-1.5 overflow-y-auto px-1 [mask-image:linear-gradient(to_bottom,transparent,#000_18%,#000_82%,transparent)]"
      ref=${containerRef}
    >
      <div class="h-20 shrink-0" aria-hidden="true"></div>
      ${parsed.map(
        (line, index) => html`<p
          key=${index}
          data-lyric-index=${index}
          class=${`bm-lyric-line m-0 text-center text-[12.5px] leading-relaxed transition-all duration-200 ${index === active ? 'is-active text-[15px] font-semibold text-accent opacity-100' : 'opacity-50'}`}
        >
          ${line.text}
        </p>`,
      )}
      <div class="h-20 shrink-0" aria-hidden="true"></div>
    </div>

    ${showTranslation && lyrics.translatedLines?.length
      ? html`<div class="mt-2 border-t border-dashed border-line pt-1.5 text-[11.5px] text-muted">
          ${lyrics.translatedLines.map((line, index) => html`<p class="my-0.5" key=${index}>${line}</p>`)}
        </div>`
      : null}
  </section>`;
}
