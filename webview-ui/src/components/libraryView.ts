import { html } from 'htm/preact';
import type {
  ImportStateView,
  LibraryDetailView,
  LibrarySyncStateView,
  LibraryView as LibraryViewData,
  PlayerCommand,
} from '../../../shared/protocol';
import { EmptyState, IconButton, TextButton, TrackRow, SearchField } from './common';

function importLabel(state: ImportStateView): string {
  switch (state.status) {
    case 'running':
      return `正在导入 ${state.processed}/${state.total}，已匹配 ${state.matched}`;
    case 'done':
      return `导入完成：${state.matched}/${state.total} 首${state.collectionName ? ` · ${state.collectionName}` : ''}`;
    case 'cancelled':
      return '已取消导入';
    case 'failed':
      return `导入失败${state.message ? `：${state.message}` : ''}`;
    case 'idle':
      return '';
  }
}

export function LibraryView(props: {
  library: LibraryViewData;
  detail: LibraryDetailView | null;
  filter: string;
  importState: ImportStateView | null;
  syncState: LibrarySyncStateView | null;
  onFilterChange: (value: string) => void;
  onDismissImport: () => void;
  send: (command: PlayerCommand) => void;
  onCloseDetail: () => void;
}) {
  const query = props.filter.trim().toLowerCase();
  const matches = (value: string | undefined): boolean =>
    !query || (value ?? '').toLowerCase().includes(query);

  const collections = props.library.collections.filter((collection) =>
    matches(collection.name),
  );
  const detail = props.detail
    ? {
        ...props.detail,
        items: props.detail.items.filter(
          (item) => matches(item.title) || matches(item.author) || matches(item.artist),
        ),
      }
    : null;

  return html`<section
    class="bm-library flex flex-1 flex-col overflow-y-auto p-3.5 [scrollbar-gutter:stable_both-edges]"
  >
    <header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
      <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">收藏</h2>
      <div class="flex flex-col items-end gap-1">
        <div class="flex flex-wrap items-center justify-end gap-1">
          <span class="text-[9px] uppercase tracking-wider text-muted">本地</span>
          <${TextButton}
            label="新建收藏夹"
            icon="plus"
            onClick=${() => props.send({ type: 'library/create' })}
          />
          <${TextButton}
            label="导入歌单"
            icon="plus"
            onClick=${() => props.send({ type: 'importPlaylist' })}
          />
        </div>
        <div class="flex flex-wrap items-center justify-end gap-1">
          <span class="text-[9px] uppercase tracking-wider text-muted">B 站</span>
          <${TextButton}
            label="导入收藏夹"
            icon="refresh"
            onClick=${() => props.send({ type: 'library/addRemote' })}
          />
          <${TextButton}
            label="收藏当前"
            icon="heart"
            onClick=${() => props.send({ type: 'favoriteToBilibili' })}
          />
        </div>
      </div>
    </header>
    <p class="m-0 mb-2 text-[10.5px] leading-relaxed text-muted">
      本地收藏不联网；B 站操作需要登录，会读写你的 B 站账号。
    </p>

    <div class="mb-2">
      <${SearchField}
        value=${props.filter}
        placeholder="过滤收藏夹、歌曲"
        ariaLabel="过滤收藏"
        onInput=${props.onFilterChange}
        onClear=${() => props.onFilterChange('')}
      />
    </div>

    ${props.importState && props.importState.status !== 'idle'
      ? html`<div
          class=${`mb-2 flex items-center justify-between gap-2 rounded-md border bg-raised px-2.5 py-1.5 text-xs ${props.importState.status === 'failed' ? 'border-danger' : 'border-line'}`}
          role="status"
        >
          <div class="flex min-w-0 flex-col gap-1">
            <span>${importLabel(props.importState)}</span>
            ${props.importState.status === 'running'
              ? html`<progress
                  class="h-1 w-full accent-accent"
                  max=${Math.max(1, props.importState.total)}
                  value=${props.importState.processed}
                ></progress>`
              : null}
          </div>
          ${props.importState.status === 'running'
            ? html`<${IconButton}
                icon="close"
                title="取消导入"
                onClick=${() => props.send({ type: 'import/cancel' })}
              />`
            : html`<${IconButton}
                icon="close"
                title="关闭导入状态"
                onClick=${props.onDismissImport}
              />`}
        </div>`
      : null}

    ${collections.length === 0
      ? html`<${EmptyState}
          title=${query ? '没有匹配的收藏夹' : '还没有收藏夹'}
          detail=${query ? '尝试其他关键词。' : '同步 B 站收藏夹或导入歌单后显示。'}
          icon="heart"
        />`
      : html`<div class="flex flex-col gap-px">
          ${collections.map(
            (collection) => html`<div
              class="bm-collection-row group flex items-center gap-2 rounded-md p-1.5 hover:bg-[var(--vscode-list-hoverBackground)]"
              key=${collection.id}
            >
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="truncate text-[12.5px]">${collection.name}</span>
                <span class="truncate text-[10.5px] text-muted">
                  ${collection.count} 首${collection.remoteMediaId !== undefined
                    ? ' · B 站收藏夹'
                    : ''}
                </span>
                ${props.syncState?.collectionId === collection.id
                  ? html`<span
                      class=${`text-[11px] ${props.syncState.status === 'failed' ? 'text-danger' : props.syncState.status === 'syncing' ? 'text-accent' : 'text-muted'}`}
                    >
                      ${props.syncState.status === 'syncing'
                        ? '同步中…'
                        : props.syncState.status === 'done'
                          ? `已同步${props.syncState.message ? `：${props.syncState.message}` : ''}`
                          : `同步失败${props.syncState.message ? `：${props.syncState.message}` : ''}`}
                    </span>`
                  : null}
              </div>
              <${IconButton}
                icon="list"
                title="查看歌曲"
                onClick=${() =>
                  props.send({ type: 'library/open', collectionId: collection.id })}
              />
              ${collection.remoteMediaId !== undefined
                ? html`<${IconButton}
                    icon="refresh"
                    title=${props.syncState?.collectionId === collection.id &&
                    props.syncState.status === 'syncing'
                      ? '同步中…'
                      : '同步 B 站收藏夹'}
                    disabled=${props.syncState?.collectionId === collection.id &&
                    props.syncState.status === 'syncing'}
                    onClick=${() =>
                      props.send({ type: 'library/sync', collectionId: collection.id })}
                  />`
                : null}
              <${IconButton}
                icon="play"
                title="播放收藏夹"
                disabled=${collection.count === 0}
                onClick=${() =>
                  props.send({ type: 'library/play', collectionId: collection.id, index: 0 })}
              />
            </div>`,
          )}
        </div>`}

    ${detail
      ? html`<header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
            <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">
              ${detail.name}
            </h2>
            <div class="flex items-center gap-1">
              <${IconButton}
                icon="edit"
                title="重命名收藏夹"
                onClick=${() =>
                  props.send({ type: 'library/rename', collectionId: detail.collectionId })}
              />
              <${IconButton}
                icon="trash"
                title="删除收藏夹"
                onClick=${() =>
                  props.send({ type: 'library/delete', collectionId: detail.collectionId })}
              />
              <${IconButton}
                icon="close"
                title="关闭收藏夹详情"
                onClick=${props.onCloseDetail}
              />
            </div>
          </header>
          <div class="flex flex-col gap-px">
            ${detail.items.length === 0
              ? html`<p class="m-0 text-[11px] text-muted">${query ? '没有匹配的歌曲。' : '收藏夹为空。'}</p>`
              : detail.items.map(
                  (item, index) => html`<${TrackRow}
                    key=${item.id}
                    title=${item.title}
                    subtitle=${item.artist ?? item.author}
                    coverUrl=${item.coverUrl}
                    coverFallbackUrl=${item.coverFallbackUrl}
                    onPlay=${() =>
                      props.send({
                        type: 'library/play',
                        collectionId: detail.collectionId,
                        index,
                      })}
                    onRemove=${() =>
                      props.send({
                        type: 'library/removeItem',
                        collectionId: detail.collectionId,
                        itemId: item.id,
                      })}
                  />`,
                )}
          </div>`
      : null}
  </section>`;
}
