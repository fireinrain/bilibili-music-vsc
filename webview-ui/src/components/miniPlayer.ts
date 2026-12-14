import { html } from '../i18nHtml';
import type { PlaybackStatusView, PlayerCommand, TrackView } from '../../../shared/protocol';
import { IconButton } from './common';
import { Icon } from './icons';

/** Compact transport shown at the bottom of every non-player tab. */
export function MiniPlayer(props: {
  track: TrackView;
  playback: PlaybackStatusView;
  onOpen: () => void;
  send: (command: PlayerCommand) => void;
}) {
  const playing = props.playback.status === 'playing';
  const duration = props.playback.durationSeconds ?? props.track.durationSeconds ?? 0;
  const position = Math.min(props.playback.positionSeconds, duration || props.playback.positionSeconds);

  return html`<div
    class="relative flex flex-none items-center gap-2 border-t border-line bg-surface px-3 py-1.5 shadow-[0_-6px_18px_rgba(0,0,0,0.18)]"
  >
    ${duration > 0
      ? html`<progress
          class="absolute inset-x-0 top-0 h-0.5 w-full accent-accent"
          max=${duration}
          value=${position}
          aria-label="播放进度"
        ></progress>`
      : null}

    <button
      type="button"
      class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left"
      title="打开播放页"
      onClick=${props.onOpen}
    >
      ${props.track.coverUrl
        ? html`<img
            class="h-9 w-9 shrink-0 rounded object-cover"
            src=${props.track.coverUrl}
            alt=""
            loading="lazy"
            onError=${(event: Event) => {
              const image = event.currentTarget as HTMLImageElement;
              if (props.track.coverFallbackUrl && image.src !== props.track.coverFallbackUrl) {
                image.src = props.track.coverFallbackUrl;
              }
            }}
          />`
        : html`<span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-raised text-muted"
            ><${Icon} name="music" size=${18}
          /></span>`}
      <span class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="truncate text-[12px]"
          >${props.track.songTitle ?? props.track.title}</span
        >
        <span class="truncate text-[10px] text-muted"
          >${props.track.artist ?? props.track.author}</span
        >
      </span>
    </button>

    <${IconButton} icon="prev" title="上一首" onClick=${() => props.send({ type: 'previous' })} />
    <${IconButton}
      icon=${playing ? 'pause' : 'play'}
      title=${playing ? '暂停' : '播放'}
      onClick=${() => props.send({ type: 'toggle' })}
    />
    <${IconButton} icon="next" title="下一首" onClick=${() => props.send({ type: 'next' })} />
  </div>`;
}
