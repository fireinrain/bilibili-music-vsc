import { html } from '../i18nHtml';
import { useState } from 'preact/hooks';
import type { LibraryHistoryView, PlayerCommand } from '../../../shared/protocol';
import { EmptyState, IconButton, SearchField, TrackRow } from './common';

function recentUrl(entry: LibraryHistoryView): string {
  if (entry.bvid) {
    const page = entry.page && entry.page > 1 ? `?p=${entry.page}` : '';
    return `https://www.bilibili.com/video/${entry.bvid}${page}`;
  }
  if (entry.aid) {
    return `https://www.bilibili.com/video/av${entry.aid}`;
  }
  return '';
}

function dayLabel(epochMs: number, now = new Date()): string {
  if (epochMs <= 0) {
    return '更早';
  }
  const date = new Date(epochMs);
  const sameDay = (a: Date, b: Date): boolean =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay(date, now)) {
    return '今天';
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) {
    return '昨天';
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function groupByDay(
  entries: readonly LibraryHistoryView[],
): Array<{ label: string; entries: LibraryHistoryView[] }> {
  const groups: Array<{ label: string; entries: LibraryHistoryView[] }> = [];
  for (const entry of entries) {
    const label = dayLabel(entry.playedAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.entries.push(entry);
    } else {
      groups.push({ label, entries: [entry] });
    }
  }
  return groups;
}

export function RecentView(props: {
  history: readonly LibraryHistoryView[];
  send: (command: PlayerCommand) => void;
}) {
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLowerCase();
  const matches = (value: string | undefined): boolean =>
    !query || (value ?? '').toLowerCase().includes(query);

  const entries = props.history.filter(
    (entry) =>
      matches(entry.title) ||
      matches(entry.author) ||
      matches(entry.artist) ||
      matches(entry.pageTitle),
  );
  const groups = groupByDay(entries);

  return html`<section
    class="flex flex-1 flex-col overflow-y-auto p-3.5 [scrollbar-gutter:stable_both-edges]"
  >
    <header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
      <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">
        最近播放 <span class="font-normal">${props.history.length}</span>
      </h2>
      ${props.history.length > 0
        ? html`<${IconButton}
            icon="trash"
            title="清空最近播放"
            onClick=${() => props.send({ type: 'history/clear' })}
          />`
        : null}
    </header>

    <div class="mb-2">
      <${SearchField}
        value=${filter}
        placeholder="搜索最近播放"
        ariaLabel="搜索最近播放"
        onInput=${setFilter}
        onClear=${() => setFilter('')}
      />
    </div>

    ${entries.length === 0
      ? html`<${EmptyState}
          title=${props.history.length === 0 ? '还没有播放记录' : '没有匹配的记录'}
          detail=${props.history.length === 0
            ? '播放过的歌曲会显示在这里。'
            : '尝试其他关键词。'}
          icon="music"
        />`
      : groups.map(
          (group) => html`<div class="mb-2" key=${group.label}>
            <h3 class="m-0 mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
              ${group.label}
            </h3>
            <div class="flex flex-col gap-px">
              ${group.entries.map((entry) => {
                const url = recentUrl(entry);
                const part =
                  entry.page !== undefined
                    ? `P${entry.page}${entry.pageTitle ? ` · ${entry.pageTitle}` : ''}`
                    : entry.pageTitle;
                const subtitle = [part, entry.artist ?? entry.author]
                  .filter(Boolean)
                  .join(' · ');
                return html`<${TrackRow}
                  key=${entry.itemId}
                  title=${entry.title}
                  subtitle=${subtitle}
                  coverUrl=${entry.coverUrl}
                  removeTitle="删除记录"
                  onRemove=${() =>
                    props.send({ type: 'history/remove', itemId: entry.itemId })}
                  onPlay=${url
                    ? () => props.send({ type: 'addByUrl', value: url })
                    : undefined}
                />`;
              })}
            </div>
          </div>`,
        )}
  </section>`;
}
