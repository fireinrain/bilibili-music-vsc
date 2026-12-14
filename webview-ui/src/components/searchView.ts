import { html } from '../i18nHtml';
import { useEffect, useRef, useState } from 'preact/hooks';
import type {
  PlayerCommand,
  QueueView,
  SearchView as SearchViewData,
} from '../../../shared/protocol';
import { EmptyState, ErrorBanner, IconButton, TrackRow, SearchField } from './common';
import { Icon } from './icons';

export function SearchView(props: {
  search: SearchViewData | null;
  queue: QueueView;
  send: (command: PlayerCommand) => void;
}) {
  const [query, setQuery] = useState('');
  const [resultType, setResultType] = useState<'video' | 'user'>('video');
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [pendingPage, setPendingPage] = useState<number | null>(null);
  const pendingPageRef = useRef<number | null>(null);

  useEffect(() => {
    if (props.search?.query !== undefined) {
      setQuery(props.search.query);
    }
    if (props.search?.resultType) {
      setResultType(props.search.resultType);
    }
    setPending(new Set());
    pendingPageRef.current = null;
    setPendingPage(null);
  }, [props.search?.query, props.search?.resultType]);

  useEffect(() => {
    if (pendingPage !== null && (props.search?.page ?? 0) >= pendingPage) {
      pendingPageRef.current = null;
      setPendingPage(null);
    }
  }, [props.search?.page, pendingPage]);

  useEffect(() => {
    if (pendingPage === null) {
      return;
    }
    const timer = setTimeout(() => {
      pendingPageRef.current = null;
      setPendingPage(null);
    }, 8000);
    return () => clearTimeout(timer);
  }, [pendingPage]);

  const isQueued = (video: { aid: number; bvid: string }): boolean =>
    props.queue.items.some((item) =>
      video.bvid ? item.bvid === video.bvid : item.aid === video.aid,
    );

  const submit = (page = 1): void => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    props.send({ type: 'search', query: trimmed, page, resultType });
  };

  const search = props.search;

  const requestMore = (): void => {
    if (!search || !search.hasMore || pendingPageRef.current !== null) {
      return;
    }
    const next = search.page + 1;
    pendingPageRef.current = next;
    setPendingPage(next);
    props.send({
      type: 'search',
      query: search.query,
      page: next,
      resultType: search.resultType,
    });
  };

  const handleScroll = (event: Event): void => {
    const element = event.currentTarget as HTMLElement;
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 120) {
      requestMore();
    }
  };

  return html`<section
    class="bm-search flex flex-1 flex-col gap-2 overflow-y-auto p-3.5 [scrollbar-gutter:stable_both-edges]"
    onScroll=${handleScroll}
  >
    <form
      class="block"
      onSubmit=${(event: Event) => {
        event.preventDefault();
        submit();
      }}
    >
      <${SearchField}
        value=${query}
        placeholder="搜索关键词、B 站链接、BV/AV 号"
        ariaLabel="搜索"
        onInput=${(value: string) => {
          setQuery(value);
          if (value.trim()) {
            props.send({ type: 'search/suggest', term: value });
          }
        }}
        onSubmit=${() => submit()}
        onClear=${() => setQuery('')}
      />
    </form>

    ${search?.suggestions?.length
      ? html`<div class="flex flex-wrap gap-1">
          ${search.suggestions.map(
            (suggestion) => html`<button
              type="button"
              class="bm-chip max-w-full cursor-pointer truncate rounded-full border border-line bg-transparent px-2 py-0.5 text-[11px] hover:bg-hover"
              onClick=${() => {
                setQuery(suggestion);
                props.send({
                  type: 'search',
                  query: suggestion,
                  page: 1,
                  resultType,
                });
              }}
            >
              ${suggestion}
            </button>`,
          )}
        </div>`
      : null}

    ${!search?.suggestions?.length && search?.history?.length
      ? html`<div class="bm-history flex flex-col gap-1.5 rounded-lg border border-line bg-raised p-2.5">
          <div class="flex items-center justify-between">
            <span class="text-[11px] text-muted">最近搜索</span>
            <${IconButton}
              icon="trash"
              title="清空搜索历史"
              compact
              onClick=${() => props.send({ type: 'search/historyClear' })}
            />
          </div>
          <div class="flex flex-wrap gap-1">
            ${search.history.map(
              (keyword) => html`<div class="flex items-center gap-0.5" key=${keyword}>
                <button
                  type="button"
                  class="bm-chip max-w-full cursor-pointer truncate rounded-full border border-line bg-transparent px-2 py-0.5 text-[11px] hover:bg-hover"
                  title=${keyword}
                  onClick=${() => {
                    setQuery(keyword);
                    props.send({ type: 'search', query: keyword, page: 1, resultType });
                  }}
                >
                  ${keyword}
                </button>
                <button
                  type="button"
                  class="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent opacity-40 hover:bg-hover hover:opacity-100"
                  aria-label=${`删除搜索记录 ${keyword}`}
                  title="删除"
                  onClick=${() =>
                    props.send({ type: 'search/historyRemove', query: keyword })}
                >
                  <${Icon} name="close" size=${12} />
                </button>
              </div>`,
            )}
          </div>
        </div>`
      : null}

    <div class="flex self-start gap-0.5 rounded-md bg-raised p-0.5" role="tablist" aria-label="搜索类型">
      ${(['video', 'user'] as const).map(
        (type) => html`<button
          type="button"
          role="tab"
          aria-selected=${resultType === type}
          class=${`cursor-pointer rounded border-0 px-3 py-0.5 text-xs ${resultType === type ? 'bg-btn text-btn-fg' : 'bg-transparent hover:bg-hover'}`}
          onClick=${() => {
            setResultType(type);
            if (query.trim()) {
              props.send({ type: 'search', query: query.trim(), page: 1, resultType: type });
            }
          }}
        >
          ${type === 'video' ? '视频' : 'UP 主'}
        </button>`,
      )}
    </div>

    ${search?.error ? html`<${ErrorBanner} message=${search.error} />` : null}

    ${search && (search.videos?.length ?? 0) + (search.users?.length ?? 0) > 0
      ? html`<p class="m-0 text-[10.5px] text-muted">双击视频结果可直接播放</p>`
      : null}

    ${!search || (!search.videos?.length && !search.users?.length)
      ? html`<${EmptyState}
          title=${search ? '没有结果' : '搜索 B 站内容'}
          detail="输入关键词或 B 站链接后回车"
          icon="search"
        />`
      : html`<div class="flex flex-col gap-px">
          ${(search.videos ?? []).map((video) => {
            const key = video.bvid || String(video.aid);
            const queued = isQueued(video) || pending.has(key);
            return html`<${TrackRow}
              key=${`v-${key}`}
              title=${video.title}
              subtitle=${video.author}
              coverUrl=${video.coverUrl}
              actionIcon=${queued ? 'check' : 'plus'}
              actionTitle=${queued ? '已在队列中' : '加入队列'}
              actionDisabled=${queued}
              onDoubleClick=${() => {
                setPending((previous) => new Set(previous).add(key));
                props.send({
                  type: 'addAndPlay',
                  value: video.bvid
                    ? `https://www.bilibili.com/video/${video.bvid}`
                    : String(video.aid),
                });
              }}
              onAction=${() => {
                setPending((previous) => new Set(previous).add(key));
                props.send({
                  type: 'addByUrl',
                  value: video.bvid
                    ? `https://www.bilibili.com/video/${video.bvid}`
                    : String(video.aid),
                });
              }}
            />`;
          })}
          ${(search.users ?? []).map(
            (user) => html`<div
              class="flex items-center gap-2 rounded-md p-1.5 hover:bg-[var(--vscode-list-hoverBackground)]"
              key=${`u-${user.mid}`}
            >
              ${user.avatarUrl
                ? html`<img
                    class="h-8 w-8 shrink-0 rounded-full object-cover"
                    src=${user.avatarUrl}
                    alt=""
                    loading="lazy"
                  />`
                : html`<span class="h-8 w-8 shrink-0 rounded-full bg-raised"></span>`}
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="truncate text-[12.5px]">${user.name}</span>
                <span class="truncate text-[10.5px] text-muted"
                  >${user.sign || `UID ${user.mid}`}</span
                >
              </div>
            </div>`,
          )}
        </div>`}

    ${search?.hasMore
      ? html`<button
          type="button"
          class="bm-load-more cursor-pointer self-center rounded-md border border-line bg-transparent px-3.5 py-1 text-xs hover:bg-hover disabled:opacity-50"
          disabled=${pendingPage !== null}
          onClick=${requestMore}
        >
          ${pendingPage !== null ? '加载中…' : '加载更多'}
        </button>`
      : null}
    ${pendingPage !== null
      ? html`<p class="m-0 text-[11px] text-muted">正在加载第 ${pendingPage} 页…</p>`
      : null}
  </section>`;
}
