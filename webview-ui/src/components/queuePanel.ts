import { html } from '../i18nHtml';
import { useState } from 'preact/hooks';
import type { QueueView } from '../../../shared/protocol';
import { computeDropIndex, type DropPosition } from '../store/queueDrag';
import { IconButton, TrackRow } from './common';

interface DropState {
  index: number;
  position: DropPosition;
}

export function QueuePanel(props: {
  queue: QueueView;
  onPlay: (index: number) => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onClear: () => void;
}) {
  const { queue } = props;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [drop, setDrop] = useState<DropState | null>(null);

  const resetDrag = (): void => {
    setDragIndex(null);
    setDrop(null);
  };

  const autoScroll = (event: DragEvent): void => {
    let node = (event.currentTarget as HTMLElement).parentElement;
    while (node) {
      if (node.scrollHeight > node.clientHeight) {
        const rect = node.getBoundingClientRect();
        const edge = 36;
        if (event.clientY < rect.top + edge) {
          node.scrollTop -= 12;
        } else if (event.clientY > rect.bottom - edge) {
          node.scrollTop += 12;
        }
        return;
      }
      node = node.parentElement;
    }
  };

  const handleDragOver = (index: number, event: DragEvent): void => {
    if (dragIndex === null) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const position: DropPosition =
      event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (!drop || drop.index !== index || drop.position !== position) {
      setDrop({ index, position });
    }
    autoScroll(event);
  };

  const handleDrop = (index: number, event: DragEvent): void => {
    event.preventDefault();
    if (dragIndex === null) {
      resetDrag();
      return;
    }
    const position = drop?.index === index ? drop.position : 'after';
    const to = computeDropIndex(dragIndex, index, position, queue.items.length);
    if (to !== dragIndex) {
      props.onMove(dragIndex, to);
    }
    resetDrag();
  };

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
          ${queue.items.length > 1
            ? html`<p class="m-0 mb-1 text-[10.5px] text-muted">按住并拖动歌曲可排序</p>`
            : null}
          ${queue.items.map(
            (item, index) => html`<div
              key=${item.id}
              data-queue-index=${index}
              role="listitem"
              draggable=${true}
              class=${`relative ${dragIndex === index ? 'opacity-40' : ''}`}
              onDragStart=${(event: DragEvent) => {
                setDragIndex(index);
                if (event.dataTransfer) {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', String(index));
                }
              }}
              onDragOver=${(event: DragEvent) => handleDragOver(index, event)}
              onDrop=${(event: DragEvent) => handleDrop(index, event)}
              onDragEnd=${resetDrag}
            >
              ${drop?.index === index && drop.position === 'before'
                ? html`<div
                    class="pointer-events-none absolute inset-x-0 -top-px z-10 h-0.5 rounded bg-accent"
                  ></div>`
                : null}
              <${TrackRow}
                index=${index}
                active=${index === queue.currentIndex}
                title=${item.title}
                subtitle=${[item.artist ?? item.author, item.pageTitle]
                  .filter(Boolean)
                  .join(' · ')}
                coverUrl=${item.coverUrl}
                coverFallbackUrl=${item.coverFallbackUrl}
                onPlay=${() => props.onPlay(index)}
                onRemove=${() => props.onRemove(index)}
                onMoveUp=${index > 0 ? () => props.onMove(index, index - 1) : undefined}
                onMoveDown=${index < queue.items.length - 1
                  ? () => props.onMove(index, index + 1)
                  : undefined}
              />
              ${drop?.index === index && drop.position === 'after'
                ? html`<div
                    class="pointer-events-none absolute inset-x-0 -bottom-px z-10 h-0.5 rounded bg-accent"
                  ></div>`
                : null}
            </div>`,
          )}
        </div>`}
  </section>`;
}
