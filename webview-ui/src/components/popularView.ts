import { html } from '../i18nHtml';
import { useEffect, useState } from 'preact/hooks';
import type { PlayerCommand, PopularView as PopularViewData } from '../../../shared/protocol';
import { EmptyState, ErrorBanner, IconButton, SearchField, TrackRow } from './common';

export function PopularView(props: {
  popular: PopularViewData | null;
  send: (command: PlayerCommand) => void;
}) {
  const [filter, setFilter] = useState('');

  useEffect(() => {
    if (!props.popular) {
      props.send({ type: 'popular/refresh' });
    }
  }, []);

  const query = filter.trim().toLowerCase();
  const matches = (value: string | undefined): boolean =>
    !query || (value ?? '').toLowerCase().includes(query);
  const items = (props.popular?.items ?? []).filter(
    (item) => matches(item.title) || matches(item.author),
  );

  return html`<section
    class="flex flex-1 flex-col overflow-y-auto p-3.5 [scrollbar-gutter:stable_both-edges]"
  >
    <header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
      <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">
        热门音乐 <span class="font-normal">${props.popular?.items.length ?? 0}</span>
      </h2>
      <${IconButton}
        icon="refresh"
        title="刷新热门"
        onClick=${() => props.send({ type: 'popular/refresh' })}
      />
    </header>

    <div class="mb-2">
      <${SearchField}
        value=${filter}
        placeholder="搜索热门音乐"
        ariaLabel="搜索热门"
        onInput=${setFilter}
        onClear=${() => setFilter('')}
      />
    </div>

    ${props.popular?.error ? html`<${ErrorBanner} message=${props.popular.error} />` : null}

    ${props.popular && items.length > 0
      ? html`<p class="m-0 mb-1 text-[10.5px] text-muted">双击歌曲可直接播放</p>`
      : null}
    ${!props.popular
      ? html`<p class="m-0 text-[11px] text-muted">正在加载热门音乐…</p>`
      : items.length === 0
        ? html`<${EmptyState}
            title="没有热门内容"
            detail=${query ? '尝试其他关键词。' : '稍后重试。'}
            icon="music"
          />`
        : html`<div class="flex flex-col gap-px">
            ${items.map(
              (item, index) => html`<${TrackRow}
                key=${item.bvid || String(item.aid)}
                index=${index}
                title=${item.title}
                subtitle=${item.author}
                coverUrl=${item.coverUrl}
                actionIcon="plus"
                actionTitle="加入队列"
                onDoubleClick=${() =>
                  props.send({
                    type: 'addAndPlay',
                    value: item.bvid
                      ? `https://www.bilibili.com/video/${item.bvid}`
                      : String(item.aid),
                  })}
                onAction=${() =>
                  props.send({
                    type: 'addByUrl',
                    value: item.bvid
                      ? `https://www.bilibili.com/video/${item.bvid}`
                      : String(item.aid),
                  })}
              />`,
            )}
          </div>`}
  </section>`;
}
