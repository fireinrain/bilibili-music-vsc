import { html } from '../i18nHtml';
import { useEffect, useState } from 'preact/hooks';import type { PlayerCommand, PlaybackStatus } from '../../../shared/protocol';import { formatClock } from '../../../shared/time';
import { t } from '../i18n';
import type { WebviewState } from '../store/state';
import { Icon } from './icons';
import { EmptyState, IconButton, Slider } from './common';
import { LyricsPanel } from './lyricsPanel';
import { PartSelector } from './partSelector';
import { QueuePanel } from './queuePanel';
import { SleepControl } from './sleepControl';
import { Spectrum } from './spectrum';

const STATUS_LABELS: Record<PlaybackStatus, string> = {
  idle: '空闲',
  resolving: '解析中…',
  ready: '就绪',
  loading: '加载中…',
  playing: '正在播放',
  paused: '已暂停',
  buffering: '缓冲中…',
  ended: '播放结束',
  error: '播放出错',
};

export function PlayerView(props: {
  state: WebviewState;
  send: (command: PlayerCommand) => void;
  analyser?: AnalyserNode | null;
}) {
  const { queue, playback, lyrics, parts, sleepTimer, wasmBusy } = props.state;
  const [panel, setPanel] = useState<'lyrics' | 'queue'>('lyrics');
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  const track = queue.currentIndex === null ? null : (queue.items[queue.currentIndex] ?? null);
  const duration = playback.durationSeconds ?? track?.durationSeconds ?? null;
  const canSeek = (playback.canSeek ?? true) && duration !== null && duration > 0;
  const playing = playback.status === 'playing';
  const displaySeconds = scrubSeconds ?? playback.positionSeconds;

  useEffect(() => {
    if (scrubSeconds === null) {
      return;
    }
    if (Math.abs(playback.positionSeconds - scrubSeconds) < 0.75) {
      setScrubSeconds(null);
    }
  }, [playback.positionSeconds, scrubSeconds]);

  useEffect(() => {
    if (scrubSeconds === null) {
      return;
    }
    const timer = setTimeout(() => setScrubSeconds(null), 2000);
    return () => clearTimeout(timer);
  }, [scrubSeconds]);

  useEffect(() => {
    setScrubSeconds(null);
  }, [queue.currentItemId]);

  return html`<section class="bm-player flex min-h-0 flex-1 flex-col">
    <div
      class="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-3.5 pb-2.5 pt-4 [scrollbar-gutter:stable_both-edges]"
    >
      <div
        class="flex flex-col items-center gap-3 text-center min-[560px]:flex-row min-[560px]:items-end min-[560px]:text-left"
      >
        ${track?.coverUrl
          ? html`<img
              class="aspect-square w-[min(168px,62vw)] shrink-0 rounded-[14px] object-cover shadow-[0_16px_40px_-20px_var(--bm-accent),0_10px_30px_rgba(0,0,0,0.4)] min-[560px]:w-[140px]"
              src=${track.coverUrl}
              alt=""
              onError=${(event: Event) => {
                const image = event.currentTarget as HTMLImageElement;
                if (track.coverFallbackUrl && image.src !== track.coverFallbackUrl) {
                  image.src = track.coverFallbackUrl;
                }
              }}
            />`
          : html`<div
              class="flex aspect-square w-[min(168px,62vw)] shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-raised to-transparent text-muted min-[560px]:w-[140px]"
            >
              <${Icon} name="music" size=${48} />
            </div>`}

        <div
          class="flex min-w-0 max-w-full flex-col items-center gap-1 min-[560px]:items-start"
        >
          <h2 class="m-0 max-w-full truncate text-base font-semibold leading-snug">
            ${track?.songTitle ?? track?.title ?? '未在播放'}
          </h2>
          <p class="m-0 max-w-full truncate text-[11.5px] text-muted">
            ${[track?.artist ?? track?.author, track?.pageTitle].filter(Boolean).join(' · ')}
          </p>
          ${wasmBusy
            ? html`<span
                class="rounded-full bg-[var(--vscode-badge-background,rgba(128,128,128,0.2))] px-2 py-0.5 text-[10px] text-accent"
                >WASM 转码中…</span
              >`
            : html`<span
                class=${`rounded-full px-2 py-0.5 text-[10px] ${
                  playback.status === 'error'
                    ? 'bg-raised text-danger'
                    : playback.status === 'playing'
                      ? 'bg-accent text-accent-contrast'
                      : 'bg-raised text-muted'
                }`}
              >
                ${t(STATUS_LABELS[playback.status])}
              </span>`}
          ${playback.errorMessage
            ? html`<span class="max-w-full break-words text-[11px] text-danger"
                >${playback.errorMessage}</span
              >`
            : null}
        </div>
      </div>

      <${PartSelector} parts=${parts} send=${props.send} />

      <div class="flex gap-0.5 border-b border-line" role="tablist" aria-label="播放器面板">
        <button
          type="button"
          role="tab"
          aria-label="歌词"
          aria-selected=${panel === 'lyrics'}
          class=${`flex-1 cursor-pointer border-0 bg-transparent px-2 py-1.5 text-xs transition hover:bg-hover ${panel === 'lyrics' ? 'opacity-100 shadow-[inset_0_-2px_0_var(--bm-accent)]' : 'opacity-60'}`}
          onClick=${() => setPanel('lyrics')}
        >
          歌词
        </button>
        <button
          type="button"
          role="tab"
          aria-label="队列"
          aria-selected=${panel === 'queue'}
          class=${`flex-1 cursor-pointer border-0 bg-transparent px-2 py-1.5 text-xs transition hover:bg-hover ${panel === 'queue' ? 'opacity-100 shadow-[inset_0_-2px_0_var(--bm-accent)]' : 'opacity-60'}`}
          onClick=${() => setPanel('queue')}
        >
          队列 <span class="font-normal text-muted">${queue.items.length}</span>
        </button>
      </div>

      <div class="flex min-h-0 flex-1 flex-col" role="tabpanel">
        ${queue.items.length === 0
          ? html`<${EmptyState}
              title="还没有歌曲"
              detail="粘贴 B 站链接，或从搜索、收藏中添加。"
              icon="music"
            />`
          : panel === 'lyrics'
            ? html`<${LyricsPanel}
                lyrics=${lyrics}
                positionSeconds=${playback.positionSeconds}
                onOffset=${(deltaMs: number) => props.send({ type: 'lyric/offset', deltaMs })}
              />`
            : html`<${QueuePanel}
                queue=${queue}
                onPlay=${(index: number) => props.send({ type: 'queue/play', index })}
                onRemove=${(index: number) => props.send({ type: 'queue/remove', index })}
                onMove=${(from: number, to: number) =>
                  props.send({ type: 'queue/move', from, to })}
                onClear=${() => props.send({ type: 'queue/clear' })}
              />`}
      </div>
    </div>

    <div
      class="flex flex-none flex-col gap-1 border-t border-line bg-surface px-3.5 pb-2.5 pt-2 shadow-[0_-10px_24px_rgba(0,0,0,0.16)]"
    >
      <div class="bm-progress flex flex-col gap-1">
        <div class="relative h-8 w-full">
          <${Spectrum} analyser=${props.analyser ?? null} playing=${playing} />
        </div>
        <div class="flex items-center gap-1">
          <span class="w-9 shrink-0 text-left text-[10px] text-muted tabular-nums"
            >${formatClock(playback.positionSeconds)}</span
          >
          <div class="flex-1">
            <${Slider}
              label="播放进度"
              value=${displaySeconds}
              min=${0}
              max=${duration ?? 1}
              step=${0.5}
              disabled=${!canSeek}
              onInput=${(value: number) => setScrubSeconds(value)}
              onChange=${(value: number) => {
                setScrubSeconds(value);
                props.send({ type: 'seek', seconds: value });
              }}
            />
          </div>
          <span class="w-9 shrink-0 text-right text-[10px] text-muted tabular-nums"
            >${duration === null ? '--:--' : formatClock(duration)}</span
          >
        </div>
        ${playback.canSeek === false
          ? html`<p class="m-0 text-[11px] text-muted">该音轨正在转码，暂不支持拖动进度。</p>`
          : null}
      </div>

      <div class="flex flex-wrap items-center justify-center gap-1">
        <div class="flex items-center gap-1">
          <input
            class="m-0 h-4 w-[54px] cursor-pointer accent-accent"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value=${playback.muted ? 0 : playback.volume}
            aria-label="音量"
            title="音量"
            onInput=${(event: Event) =>
              props.send({
                type: 'volume',
                value: Number((event.currentTarget as HTMLInputElement).value),
              })}
          />
          <span class="whitespace-nowrap text-[9px] leading-none text-muted tabular-nums"
            >${Math.round((playback.muted ? 0 : playback.volume) * 100)}%</span
          >
        </div>
        <${IconButton}
          icon="shuffle"
          title="随机播放"
          active=${queue.mode === 'shuffle'}
          onClick=${() => props.send({ type: 'mode/toggleShuffle' })}
        />
        <${IconButton}
          icon="prev"
          title="上一首"
          onClick=${() => props.send({ type: 'previous' })}
        />
        <${IconButton}
          icon=${playing ? 'pause' : 'play'}
          title=${playing ? '暂停' : '播放'}
          size="large"
          onClick=${() => props.send({ type: 'toggle' })}
        />
        <${IconButton} icon="next" title="下一首" onClick=${() => props.send({ type: 'next' })} />
        <${IconButton}
          icon=${queue.mode === 'singleRepeat' ? 'repeatOne' : 'repeat'}
          title="循环模式"
          active=${queue.mode !== 'sequence'}
          onClick=${() => props.send({ type: 'mode/toggleRepeat' })}
        />
        <${SleepControl} timer=${sleepTimer} send=${props.send} />
        <div class="flex items-center gap-1">
          <input
            class="m-0 h-4 w-[54px] cursor-pointer accent-accent"
            type="range"
            min="0.5"
            max="2"
            step="0.25"
            value=${playback.speed}
            aria-label="播放速度"
            title="播放速度"
            onInput=${(event: Event) =>
              props.send({
                type: 'speed',
                value: Number((event.currentTarget as HTMLInputElement).value),
              })}
          />
          <span class="whitespace-nowrap text-[9px] leading-none text-muted tabular-nums"
            >${playback.speed}×</span
          >
        </div>
        <${IconButton}
          icon="heart"
          title=${playback.isFavorite ? '取消 B 站收藏' : '收藏到默认 B 站收藏夹'}
          active=${playback.isFavorite === true}
          onClick=${() =>
            props.send({
              type: 'toggleFavorite',
              currentlyFavorite: playback.isFavorite === true,
            })}
        />
        <${IconButton}
          icon="comment"
          title="查看评论"
          onClick=${() => props.send({ type: 'comments/load' })}
        />
      </div>
    </div>
  </section>`;
}
