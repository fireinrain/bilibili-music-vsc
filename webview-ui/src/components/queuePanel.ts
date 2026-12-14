import { html } from 'htm/preact';
import type { QueueView } from '../../../shared/protocol';
import { IconButton, TrackRow } from './common';

export function QueuePanel(props: {
  queue: QueueView;
  onPlay: (index: number) => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onClear: () => void;
}) {
  const { queue } = props;
  return html`<section class="flex flex-col">
    <header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
      <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">
        队列 <span class="font-normal">${queue.items.length}</span>
      </h2>
      <${IconButton}
        icon="trash"
        title="清空队列"
        disabled=${queue.items.length === 0}
        onClick=${props.onClear}
      />
    </header>
    ${queue.items.length === 0
      ? html`<p class="m-0 text-[11px] leading-relaxed text-muted">
          队列为空。粘贴 B 站链接或从搜索/收藏添加。
        </p>`
      : html`<div class="flex flex-col gap-px" role="list">
          ${queue.items.map(
            (item, index) => html`<${TrackRow}
              key=${item.id}
              index=${index}
              active=${index === queue.currentIndex}
              title=${item.title}
              subtitle=${[item.artist ?? item.author, item.pageTitle].filter(Boolean).join(' · ')}
              coverUrl=${item.coverUrl}
              coverFallbackUrl=${item.coverFallbackUrl}
              onPlay=${() => props.onPlay(index)}
              onRemove=${() => props.onRemove(index)}
              onMoveUp=${index > 0 ? () => props.onMove(index, index - 1) : undefined}
              onMoveDown=${index < queue.items.length - 1
                ? () => props.onMove(index, index + 1)
                : undefined}
            />`,
          )}
        </div>`}
  </section>`;
}
