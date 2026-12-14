import { html } from '../i18nHtml';
import { useState } from 'preact/hooks';
import type { PartsView, PlayerCommand } from '../../../shared/protocol';
import { formatClock } from '../../../shared/time';
import { IconButton } from './common';

export function PartSelector(props: {
  parts: PartsView | null;
  send: (command: PlayerCommand) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const parts = props.parts;
  if (!parts || parts.items.length <= 1) {
    return null;
  }

  const normalizedQuery = query.trim().toLowerCase();
  const visibleParts = normalizedQuery
    ? parts.items.filter(
        (part) =>
          part.title.toLowerCase().includes(normalizedQuery) ||
          String(part.pageNumber).includes(normalizedQuery),
      )
    : parts.items;

  const currentIndex = parts.items.findIndex(
    (part) =>
      (parts.currentCid !== undefined && part.cid === parts.currentCid) ||
      (parts.currentPage !== undefined && part.pageNumber === parts.currentPage),
  );
  const current = currentIndex >= 0 ? parts.items[currentIndex] : undefined;
  const canPrevious = currentIndex > 0;
  const canNext = currentIndex >= 0 && currentIndex < parts.items.length - 1;

  return html`<div class="flex flex-col gap-1">
    <div class="flex items-center gap-1">
      <${IconButton}
        icon="chevronLeft"
        title="上一 P"
        disabled=${!canPrevious}
        onClick=${() => props.send({ type: 'part/previous' })}
      />
      <button
        type="button"
        class="min-w-0 flex-1 cursor-pointer truncate rounded-md border border-line bg-transparent px-2 py-1 text-[11.5px] hover:bg-hover"
        aria-expanded=${expanded}
        title="选择分 P"
        onClick=${() => setExpanded((value) => !value)}
      >
        ${current
          ? `P${current.pageNumber}/${parts.items.length} · ${current.title}`
          : `共 ${parts.items.length} P`}
      </button>
      <${IconButton}
        icon="chevronRight"
        title="下一 P"
        disabled=${!canNext}
        onClick=${() => props.send({ type: 'part/next' })}
      />
    </div>

    ${expanded
      ? html`<div
          class="flex max-h-[220px] flex-col gap-1 overflow-y-auto rounded-md border border-line p-1"
          role="listbox"
          aria-label="分 P 列表"
        >
          <input
            type="text"
            class="w-full rounded border border-line bg-[var(--vscode-input-background)] px-2 py-1 text-xs text-[var(--vscode-input-foreground)] outline-none placeholder:text-muted focus:border-[var(--vscode-focusBorder)]"
            placeholder="搜索分 P"
            aria-label="搜索分 P"
            value=${query}
            onInput=${(event: Event) =>
              setQuery((event.currentTarget as HTMLInputElement).value)}
          />
          ${visibleParts.length === 0
            ? html`<p class="m-0 px-1.5 py-2 text-[11px] text-muted">没有匹配的分 P。</p>`
            : visibleParts.map(
                (part) => html`<button
                  key=${part.cid}
                  type="button"
                  role="option"
                  aria-selected=${part.pageNumber === current?.pageNumber}
                  class=${`bm-part-row flex cursor-pointer items-center justify-between gap-2 rounded border-0 px-1.5 py-1 text-left text-xs hover:bg-[var(--vscode-list-hoverBackground)] ${part.pageNumber === current?.pageNumber ? 'is-active bg-active text-active-fg' : 'bg-transparent'}`}
                  onClick=${() => {
                    props.send({ type: 'part/select', pageNumber: part.pageNumber });
                    setExpanded(false);
                    setQuery('');
                  }}
                >
                  <span class="truncate">${part.pageNumber}. ${part.title}</span>
                  ${part.durationSeconds !== undefined
                    ? html`<span class="shrink-0 text-[11px] tabular-nums opacity-65"
                        >${formatClock(part.durationSeconds)}</span
                      >`
                    : null}
                </button>`,
              )}
        </div>`
      : null}
  </div>`;
}
