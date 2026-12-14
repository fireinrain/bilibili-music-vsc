import { html } from '../i18nHtml';
import { useState } from 'preact/hooks';
import type {
  CommentItemView,
  CommentRepliesView,
  CommentsView,
  CommentPostStateView,
  PlayerCommand,
} from '../../../shared/protocol';
import { EmptyState, ErrorBanner, IconButton, TextButton } from './common';

function formatDate(seconds: number): string {
  if (!seconds) {
    return '';
  }
  const date = new Date(seconds * 1000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function CommentBody(props: { comment: CommentItemView }) {
  const { comment } = props;
  return html`<div class="flex gap-2 border-b border-line py-2 last:border-b-0">
    ${comment.avatarUrl
      ? html`<img
          class="h-7 w-7 shrink-0 rounded-full object-cover"
          src=${comment.avatarUrl}
          alt=""
          loading="lazy"
        />`
      : html`<span class="h-7 w-7 shrink-0 rounded-full bg-raised"></span>`}
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-2 text-[10.5px] text-muted">
        <span class="truncate text-[12px] text-fg">${comment.author}</span>
        <span class="shrink-0">${formatDate(comment.createdAt)}</span>
      </div>
      <p class="m-0 mt-0.5 whitespace-pre-wrap break-words text-[12px] leading-relaxed">
        ${comment.content}
      </p>
      <div class="mt-0.5 text-[10.5px] text-muted">赞 ${comment.likeCount}</div>
    </div>
  </div>`;
}

export function CommentsDialog(props: {
  comments: CommentsView;
  replies: Record<string, CommentRepliesView>;
  post?: CommentPostStateView;
  send: (command: PlayerCommand) => void;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [draft, setDraft] = useState('');
  const post = props.post ?? { sending: false };

  const toggleReplies = (comment: CommentItemView): void => {
    const next = new Set(expanded);
    if (next.has(comment.rpid)) {
      next.delete(comment.rpid);
      setExpanded(next);
      return;
    }
    next.add(comment.rpid);
    setExpanded(next);
    if (!props.replies[comment.rpid]) {
      props.send({ type: 'comments/replies', root: comment.rpid, page: 1 });
    }
  };

  const handleScroll = (event: Event): void => {
    const element = event.currentTarget as HTMLElement;
    if (element.scrollHeight - element.scrollTop - element.clientHeight > 160) {
      return;
    }
    if (props.comments.hasMore && !props.comments.loading) {
      props.send({ type: 'comments/load' });
    }
  };

  return html`<div
    class="fixed inset-0 z-30 flex items-center justify-center bg-black/45 p-3 backdrop-blur-sm"
  >
    <section
      class="flex max-h-[85vh] w-full max-w-[560px] flex-col rounded-lg border border-line bg-surface shadow-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="评论"
    >
      <header class="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <h2 class="m-0 text-[12px] font-semibold">
          评论
          <span class="font-normal text-muted">${props.comments.total ?? ''}</span>
        </h2>
        <${IconButton} icon="close" title="关闭评论" onClick=${props.onClose} />
      </header>

      <div class="border-b border-line px-3 py-2">
        <textarea
          class="w-full resize-none rounded border border-line bg-[var(--vscode-input-background)] p-1.5 text-xs text-[var(--vscode-input-foreground)] outline-none focus:border-[var(--vscode-focusBorder)]"
          rows=${2}
          maxlength=${1000}
          placeholder="写评论…"
          aria-label="评论内容"
          value=${draft}
          disabled=${post.sending}
          onInput=${(event: Event) =>
            setDraft((event.currentTarget as HTMLTextAreaElement).value)}
        ></textarea>
        <div class="mt-1 flex items-center justify-between gap-2">
          <span class="text-[10px] text-muted">${draft.length}/1000</span>
          <${TextButton}
            label=${post.sending ? '发送中…' : '发送'}
            icon="check"
            disabled=${post.sending || !draft.trim()}
            onClick=${() => {
              const message = draft.trim();
              if (!message) {
                return;
              }
              props.send({ type: 'comments/post', message });
              setDraft('');
            }}
          />
        </div>
        ${post.error
          ? html`<p class="m-0 mt-1 text-[10.5px] text-danger">${post.error}</p>`
          : null}
      </div>

      <div class="bm-comments-scroll min-h-0 flex-1 overflow-y-auto px-3" onScroll=${handleScroll}>
        ${props.comments.error
          ? html`<${ErrorBanner} message=${props.comments.error} />`
          : null}
        ${props.comments.items.length === 0 && !props.comments.loading
          ? html`<${EmptyState}
              title="还没有评论"
              detail=${props.comments.hasMore ? '下滑加载更多' : '暂时没有可显示的评论。'}
              icon="comment"
            />`
          : null}

        ${props.comments.items.map((comment) => {
          const replies = props.replies[comment.rpid];
          const isOpen = expanded.has(comment.rpid);
          return html`<article key=${comment.rpid}>
            <${CommentBody} comment=${comment} />
            ${comment.replyCount > 0
              ? html`<button
                  type="button"
                  class="mb-1 ml-9 cursor-pointer border-0 bg-transparent p-0 text-[10.5px] text-accent hover:underline"
                  onClick=${() => toggleReplies(comment)}
                >
                  ${isOpen ? '收起回复' : `查看 ${comment.replyCount} 条回复`}
                </button>`
              : null}
            ${isOpen && replies
              ? html`<div class="mb-2 ml-9 border-l border-line pl-2">
                  ${replies.items.map((reply) => html`<${CommentBody} key=${reply.rpid} comment=${reply} />`)}
                  ${replies.error
                    ? html`<p class="m-0 text-[10.5px] text-danger">${replies.error}</p>`
                    : null}
                  ${replies.loading
                    ? html`<p class="m-0 text-[10.5px] text-muted">回复加载中…</p>`
                    : replies.hasMore
                      ? html`<button
                          type="button"
                          class="cursor-pointer border-0 bg-transparent p-0 text-[10.5px] text-accent hover:underline"
                          onClick=${() =>
                            props.send({
                              type: 'comments/replies',
                              root: comment.rpid,
                              page: replies.page + 1,
                            })}
                        >
                          加载更多回复
                        </button>`
                      : null}
                </div>`
              : null}
          </article>`;
        })}

        ${props.comments.loading
          ? html`<p class="m-0 py-2 text-center text-[10.5px] text-muted">评论加载中…</p>`
          : props.comments.hasMore
            ? html`<p class="m-0 py-2 text-center text-[10.5px] text-muted">下滑加载更多</p>`
            : props.comments.items.length > 0
              ? html`<p class="m-0 py-2 text-center text-[10.5px] text-muted">没有更多评论了</p>`
              : null}
      </div>
    </section>
  </div>`;
}
