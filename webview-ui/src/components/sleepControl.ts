import { html } from '../i18nHtml';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PlayerCommand, SleepTimerView } from '../../../shared/protocol';
import { formatRemaining, useSleepTimerRemaining } from '../store/sleepTimer';
import { Icon } from './icons';
import { TextButton } from './common';

/**
 * Compact sleep-timer control next to the transport buttons. The button shows
 * the remaining time while active; the popover hosts presets, a custom value
 * and cancellation.
 */
export function SleepControl(props: {
  timer: SleepTimerView | null;
  send: (command: PlayerCommand) => void;
}) {
  const [open, setOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('30');
  const remaining = useSleepTimerRemaining(props.timer?.endsAt);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const start = (minutes: number): void => {
    if (!Number.isFinite(minutes) || minutes <= 0) {
      return;
    }
    props.send({ type: 'sleepTimer', minutes, action: 'pause' });
    setOpen(false);
  };

  return html`<div class="relative flex items-center" ref=${containerRef}>
    <button
      type="button"
      class=${`flex h-[30px] cursor-pointer items-center gap-0.5 rounded-full border-0 bg-transparent px-1.5 text-[10px] transition-colors hover:bg-hover ${props.timer ? 'text-accent' : ''}`}
      title=${props.timer ? `睡眠定时 ${formatRemaining(remaining)}` : '睡眠定时'}
      aria-label=${props.timer ? `睡眠定时 ${formatRemaining(remaining)}` : '睡眠定时'}
      aria-expanded=${open}
      onClick=${() => setOpen((value) => !value)}
    >
      <${Icon} name="sleep" size=${16} />
      ${props.timer ? html`<span class="tabular-nums">${formatRemaining(remaining)}</span>` : null}
    </button>

    ${open
      ? html`<div
          class="absolute bottom-full right-0 z-20 mb-2 w-52 rounded-lg border border-line bg-raised p-2 shadow-2xl"
          role="dialog"
          aria-label="睡眠定时"
        >
          <div class="mb-1 flex items-center justify-between">
            <span class="text-[11px] text-muted">睡眠定时</span>
            ${props.timer
              ? html`<span class="text-[11px] tabular-nums text-accent"
                  >${formatRemaining(remaining)}</span
                >`
              : null}
          </div>

          <div class="flex flex-wrap gap-1">
            ${[15, 30, 60].map(
              (minutes) => html`<${TextButton}
                label="${minutes} 分钟"
                onClick=${() => start(minutes)}
              />`,
            )}
          </div>

          <div class="mt-1.5 flex items-center gap-1">
            <input
              type="number"
              min="1"
              max="180"
              step="1"
              class="w-14 rounded border border-line bg-[var(--vscode-input-background)] px-1.5 py-0.5 text-xs text-[var(--vscode-input-foreground)] outline-none focus:border-[var(--vscode-focusBorder)]"
              aria-label="自定义睡眠定时（分钟）"
              value=${customMinutes}
              onInput=${(event: Event) =>
                setCustomMinutes((event.currentTarget as HTMLInputElement).value)}
            />
            <${TextButton}
              label="设置"
              icon="check"
              onClick=${() => start(Number(customMinutes))}
            />
          </div>

          ${props.timer
            ? html`<div class="mt-1.5 flex justify-end">
                <${TextButton}
                  label="取消定时"
                  icon="close"
                  onClick=${() => {
                    props.send({ type: 'sleepTimer/cancel' });
                    setOpen(false);
                  }}
                />
              </div>`
            : null}
        </div>`
      : null}
  </div>`;
}
