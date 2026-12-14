import { html } from '../i18nHtml';
import { useEffect, useRef } from 'preact/hooks';
import { Icon, type IconName } from './icons';

export function IconButton(props: {
  icon: IconName;
  title: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  size?: 'normal' | 'large';
  compact?: boolean;
}) {
  const large = props.size === 'large';
  const sizeClass = large
    ? 'h-[46px] w-[46px] bg-btn text-btn-fg shadow-lg transition-colors hover:bg-accent hover:text-accent-contrast'
    : props.compact
      ? 'h-4 w-4 opacity-40 hover:opacity-100'
      : 'h-[30px] w-[30px]';
  const hoverClass = large ? '' : 'hover:bg-hover';

  return html`<button
    type="button"
    class=${`inline-flex cursor-pointer items-center justify-center rounded-full bg-transparent transition-colors disabled:cursor-default disabled:opacity-35 ${hoverClass} ${sizeClass} ${props.active ? 'text-accent' : ''}`}
    title=${props.title}
    aria-label=${props.title}
    aria-pressed=${props.active === undefined ? undefined : props.active ? 'true' : 'false'}
    disabled=${props.disabled}
    onClick=${props.onClick}
  >
    <${Icon}
      name=${props.icon}
      size=${large ? 22 : props.compact ? 12 : 16}
    />
  </button>`;
}

export function TextButton(props: {
  label: string;
  icon?: IconName;
  onClick?: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return html`<button
    type="button"
    class=${`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-[11.5px] transition-colors disabled:cursor-default disabled:opacity-50 ${props.primary ? 'border-transparent bg-btn text-btn-fg hover:bg-btn-hover' : 'border-line bg-transparent hover:bg-hover'}`}
    title=${props.label}
    disabled=${props.disabled}
    onClick=${props.onClick}
  >
    ${props.icon ? html`<${Icon} name=${props.icon} />` : null}
    <span>${props.label}</span>
  </button>`;
}

export function SearchField(props: {
  value: string;
  placeholder: string;
  ariaLabel: string;
  onInput: (value: string) => void;
  onSubmit?: () => void;
  onClear?: () => void;
}) {
  return html`<div
    class="flex h-[30px] items-center gap-1.5 rounded-full border border-line bg-[var(--vscode-input-background)] px-2 text-muted transition-colors focus-within:border-[var(--vscode-focusBorder)]"
  >
    <${Icon} name="search" size=${14} />
    <input
      class="min-w-0 flex-1 appearance-none border-0 bg-transparent text-xs text-[var(--vscode-input-foreground)] outline-none placeholder:text-muted focus:outline-none focus-visible:outline-none"
      type="text"
      role="searchbox"
      inputmode="search"
      placeholder=${props.placeholder}
      aria-label=${props.ariaLabel}
      value=${props.value}
      onInput=${(event: Event) =>
        props.onInput((event.currentTarget as HTMLInputElement).value)}
      onKeyDown=${(event: KeyboardEvent) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          props.onSubmit?.();
        }
      }}
    />
    ${props.value
      ? html`<${IconButton}
          icon="close"
          title="清除"
          compact
          onClick=${() => props.onClear?.()}
        />`
      : null}
  </div>`;
}

export function Slider(props: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  onInput: (value: number) => void;
  onChange?: (value: number) => void;
}) {
  const min = props.min ?? 0;
  const max = Math.max(props.max ?? 1, min);
  const value = Math.min(Math.max(props.value, min), max);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) {
      return;
    }
    const ratio = max > min ? (value - min) / (max - min) : 0;
    input.style.setProperty(
      '--bm-fill',
      `${Math.round(Math.min(1, Math.max(0, ratio)) * 1000) / 10}%`,
    );
  }, [value, min, max]);

  return html`<label class="flex min-w-[60px] flex-1" title=${props.label}>
    <span class="sr-only">${props.label}</span>
    <input
      ref=${inputRef}
      type="range"
      class="w-full cursor-pointer accent-accent disabled:cursor-default disabled:opacity-50"
      min=${min}
      max=${max}
      step=${props.step ?? 0.01}
      value=${value}
      disabled=${props.disabled}
      aria-label=${props.label}
      onInput=${(event: Event) => {
        const target = event.currentTarget as HTMLInputElement;
        props.onInput(Number(target.value));
      }}
      onChange=${props.onChange
        ? (event: Event) => {
            const target = event.currentTarget as HTMLInputElement;
            props.onChange?.(Number(target.value));
          }
        : undefined}
    />
  </label>`;
}

export function Tabs<T extends string>(props: {
  items: ReadonlyArray<{ id: T; label: string }>;
  active: T;
  onChange: (id: T) => void;
}) {
  return html`<nav class="flex gap-0.5 border-b border-line px-2.5" role="tablist">
    ${props.items.map(
      (item) => html`<button
        type="button"
        role="tab"
        class=${`cursor-pointer border-0 bg-transparent px-2.5 py-2 text-xs opacity-60 transition hover:bg-hover hover:opacity-100 ${item.id === props.active ? 'opacity-100 shadow-[inset_0_-2px_0_var(--bm-accent)]' : ''}`}
        aria-selected=${item.id === props.active}
        onClick=${() => props.onChange(item.id)}
      >
        ${item.label}
      </button>`,
    )}
  </nav>`;
}

export function TrackRow(props: {
  title: string;
  subtitle?: string;
  coverUrl?: string;
  coverFallbackUrl?: string;
  active?: boolean;
  index?: number;
  actionTitle?: string;
  actionIcon?: IconName;
  actionDisabled?: boolean;
  onPlay?: () => void;
  onDoubleClick?: () => void;
  onAction?: () => void;
  onRemove?: () => void;
  removeTitle?: string;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  return html`<div
    class=${`bm-track group flex items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-[var(--vscode-list-hoverBackground)] ${props.active ? 'is-active bg-active text-active-fg' : ''}`}
    onDblClick=${(event: MouseEvent) => {
      if (!props.onDoubleClick) {
        return;
      }
      const target = event.target;
      if (target instanceof Element && target.closest('button:not(.bm-track-main)')) {
        return;
      }
      props.onDoubleClick();
    }}
  >
    ${props.active || props.index !== undefined
      ? html`<span class="bm-track-index w-[18px] shrink-0 text-right text-[10.5px] opacity-55" aria-hidden="true">
          ${props.active
            ? html`<${Icon} name="volume" size=${14} />`
            : (props.index ?? 0) + 1}
        </span>`
      : null}
    ${props.coverUrl
      ? html`<img
          class="h-[34px] w-[34px] shrink-0 rounded-[5px] object-cover"
          src=${props.coverUrl}
          alt=""
          loading="lazy"
          onError=${(event: Event) => {
            const image = event.currentTarget as HTMLImageElement;
            if (props.coverFallbackUrl && image.src !== props.coverFallbackUrl) {
              image.src = props.coverFallbackUrl;
            }
          }}
        />`
      : html`<span
          class="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[5px] bg-raised text-muted"
          ><${Icon} name="music" size=${18}
        /></span>`}
    <button
      type="button"
      class="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 border-0 bg-transparent p-0 text-left text-inherit"
      title=${props.title}
      onClick=${props.onPlay}
    >
      <span class="truncate text-[12.5px]">${props.title}</span>
      ${props.subtitle
        ? html`<span
            class=${`truncate text-[10.5px] ${props.active ? 'text-inherit opacity-70' : 'text-muted'}`}
            >${props.subtitle}</span
          >`
        : null}
    </button>
    <span
      class=${`flex transition-opacity ${props.active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
    >
      ${props.onMoveUp
        ? html`<${IconButton} icon="chevronUp" title="上移" onClick=${props.onMoveUp} />`
        : null}
      ${props.onMoveDown
        ? html`<${IconButton} icon="chevronDown" title="下移" onClick=${props.onMoveDown} />`
        : null}
      ${props.onAction && props.actionIcon
        ? html`<${IconButton}
            icon=${props.actionIcon}
            title=${props.actionTitle ?? '操作'}
            disabled=${props.actionDisabled}
            onClick=${props.onAction}
          />`
        : null}
      ${props.onRemove
        ? html`<${IconButton}
            icon="trash"
            title=${props.removeTitle ?? '从队列移除'}
            onClick=${props.onRemove}
          />`
        : null}
    </span>
  </div>`;
}

export function EmptyState(props: { title: string; detail?: string; icon?: IconName }) {
  return html`<div
    class="my-2 flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-line px-4 py-7 text-center text-muted"
  >
    <${Icon} name=${props.icon ?? 'music'} size=${28} />
    <p class="m-0 text-[12.5px] text-fg">${props.title}</p>
    ${props.detail ? html`<span class="text-[11px]">${props.detail}</span>` : null}
  </div>`;
}

export function ErrorBanner(props: { message: string; onDismiss?: () => void }) {
  return html`<div
    class="mx-3 mt-2 flex items-center justify-between gap-2 rounded-md border border-[var(--vscode-inputValidation-errorBorder,transparent)] bg-[var(--vscode-inputValidation-errorBackground,rgba(255,0,0,0.12))] px-2.5 py-1.5 text-xs text-[var(--vscode-inputValidation-errorForeground,var(--vscode-errorForeground))]"
    role="alert"
  >
    <span>${props.message}</span>
    ${props.onDismiss
      ? html`<${IconButton} icon="close" title="关闭" onClick=${props.onDismiss} />`
      : null}
  </div>`;
}

export function Toast(props: {
  message: string;
  level: 'info' | 'warn' | 'error';
  onDismiss: () => void;
  positionClass?: string;
}) {
  const border =
    props.level === 'error' ? 'border-danger' : props.level === 'warn' ? 'border-warn' : 'border-line';
  return html`<div
    class=${`fixed inset-x-3 z-20 flex items-center justify-between gap-2 rounded-lg border bg-[var(--vscode-notifications-background,var(--vscode-editorWidget-background))] px-2.5 py-2 text-xs text-[var(--vscode-notifications-foreground,var(--vscode-foreground))] shadow-xl ${props.positionClass ?? 'bottom-3'} ${border}`}
    role="status"
  >
    <span>${props.message}</span>
    <${IconButton} icon="close" title="关闭" onClick=${props.onDismiss} />
  </div>`;
}
