import { html } from '../i18nHtml';
import { useEffect, useReducer, useRef, useState } from 'preact/hooks';
import { PROTOCOL_VERSION, type PlayerCommand } from '../../../shared/protocol';
import { t, setLocale } from '../i18n';
import { onHostMessage, postToHost } from '../bridge/vscodeApi';
import { attachAnalyser, resumeAudioContext } from '../store/audioGraph';
import { parseHexColor, relativeLuminance } from '../../../shared/color';
import { extractAccentFromImage } from '../store/accent';
import { themeAccent } from '../store/colorThemes';
import { transcodeToMp3 } from '../store/wasmFfmpeg';
import { reducer } from '../store/reducer';
import { currentTrack } from '../store/selectors';
import { initialState, type TabId } from '../store/state';
import { ErrorBanner, Tabs, Toast } from './common';
import { CommentsDialog } from './commentsDialog';
import { Icon } from './icons';
import { LibraryView } from './libraryView';
import { MiniPlayer } from './miniPlayer';
import { PlayerView } from './playerView';
import { PopularView } from './popularView';
import { RecentView } from './recentView';
import { SearchView } from './searchView';
import { SettingsView } from './settingsView';

const TAB_ITEMS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'player', label: '播放' },
  { id: 'popular', label: '热门' },
  { id: 'search', label: '搜索' },
  { id: 'recent', label: '最近' },
  { id: 'library', label: '收藏' },
  { id: 'settings', label: '设置' },
];

/** Applies the accent and a readable foreground for accent-filled controls. */
function setAccent(color: string | null): void {
  const root = document.documentElement;
  if (!color) {
    root.style.removeProperty('--bm-accent');
    root.style.removeProperty('--bm-accent-contrast');
    return;
  }
  root.style.setProperty('--bm-accent', color);
  const rgb = parseHexColor(color);
  const light = rgb ? relativeLuminance(rgb) > 0.45 : false;
  root.style.setProperty('--bm-accent-contrast', light ? '#101014' : '#ffffff');
}

export function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  setLocale(state.settingsInfo?.locale ?? 'zh-CN');
  const [needsGesture, setNeedsGesture] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const pauseReportTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekableReport = useRef<boolean | null>(null);
  const seekableTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appliedSeekId = useRef(0);
  const sessionReadyRef = useRef(false);
  const lastTimeUpdate = useRef(0);
  const session = state.session;
  const playback = state.playback;
  const track = currentTrack(state);

  useEffect(() => {
    const themeColor = themeAccent(state.settingsInfo?.colorTheme ?? 'auto');
    if (themeColor) {
      setAccent(themeColor);
      return;
    }
    const cover = track?.coverUrl;
    if (!state.accentFromCover || !cover) {
      setAccent(null);
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (cancelled) {
        return;
      }
      setAccent(extractAccentFromImage(image));
    };
    image.onerror = () => {
      if (!cancelled) {
        setAccent(null);
      }
    };
    image.src = cover;
    return () => {
      cancelled = true;
    };
  }, [track?.coverUrl, state.accentFromCover, state.settingsInfo?.colorTheme]);

  useEffect(() => {
    const dispose = onHostMessage((message) => dispatch({ type: 'host/message', message }));
    postToHost({ type: 'webview/ready', version: PROTOCOL_VERSION });
    return dispose;
  }, []);

  useEffect(() => {
    if (!state.toast) {
      return;
    }
    const timer = setTimeout(() => dispatch({ type: 'ui/dismissToast' }), 3000);
    return () => clearTimeout(timer);
  }, [state.toast]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    sessionReadyRef.current = false;

    if (!session) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      dispatch({ type: 'ui/wasmBusy', value: false });
      return;
    }

    if (session.transcode === 'wasm') {
      let cancelled = false;
      dispatch({ type: 'ui/wasmBusy', value: true });
      void (async () => {
        try {
          const response = await fetch(session.mediaUrl);
          if (!response.ok) {
            throw new Error(`audio fetch failed: ${response.status}`);
          }
          const input = new Uint8Array(await response.arrayBuffer());
          const mp3 = await transcodeToMp3(input);
          if (cancelled) {
            return;
          }
          if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
          }
          const buffer = new ArrayBuffer(mp3.byteLength);
          new Uint8Array(buffer).set(mp3);
          blobUrlRef.current = URL.createObjectURL(new Blob([buffer], { type: 'audio/mpeg' }));
          audio.src = blobUrlRef.current;
          audio.load();
          dispatch({ type: 'ui/wasmBusy', value: false });
        } catch {
          if (!cancelled) {
            dispatch({ type: 'ui/wasmBusy', value: false });
            postToHost({ type: 'audio/wasmFallback', trackId: session.trackId });
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    dispatch({ type: 'ui/wasmBusy', value: false });
    if (audio.src !== session.mediaUrl) {
      audio.src = session.mediaUrl;
      audio.load();
    }
  }, [session?.mediaUrl, session?.transcode, session?.trackId]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    audio.volume = playback.muted ? 0 : Math.min(1, Math.max(0, playback.volume));
    audio.playbackRate = playback.speed;
    if (
      playback.status === 'idle' ||
      playback.status === 'paused' ||
      playback.status === 'ended' ||
      playback.status === 'error'
    ) {
      audio.pause();
    }
    if (playback.status === 'playing' && session && !state.wasmBusy) {
      void audio
        .play()
        .then(() => setNeedsGesture(false))
        .catch(() => {
          setNeedsGesture(true);
          if (session) {
            postToHost({ type: 'audio/state', trackId: session.trackId, playing: false });
          }
        });
    }
  }, [
    playback.status,
    playback.volume,
    playback.muted,
    playback.speed,
    session?.mediaUrl,
    state.wasmBusy,
  ]);

  useEffect(() => {
    const audio = audioRef.current;
    const seek = state.seekRequest;
    if (!audio || !seek || seek.id === appliedSeekId.current) {
      return;
    }
    if (state.wasmBusy || !audio.src) {
      return;
    }
    appliedSeekId.current = seek.id;
    audio.currentTime = seek.positionSeconds;
  }, [state.seekRequest?.id, state.wasmBusy]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      setAnalyser(attachAnalyser(audio));
    }
  }, []);

  const send = (command: PlayerCommand): void => {
    resumeAudioContext();
    postToHost({ type: 'command', command });
  };

  const handleTimeUpdate = (): void => {
    const audio = audioRef.current;
    if (!audio || !session || !sessionReadyRef.current) {
      return;
    }
    const now = Date.now();
    if (now - lastTimeUpdate.current < 250) {
      return;
    }
    lastTimeUpdate.current = now;
    const offset = session.startSeconds ?? 0;
    postToHost({
      type: 'audio/timeupdate',
      trackId: session.trackId,
      positionSeconds: offset + audio.currentTime,
      durationSeconds:
        session.durationSeconds ??
        (Number.isFinite(audio.duration) ? offset + audio.duration : 0),
    });
  };

  const handleEnded = (): void => {
    if (session) {
      postToHost({ type: 'audio/ended', trackId: session.trackId });
    }
  };

  const clearPauseReport = (): void => {
    if (pauseReportTimer.current !== null) {
      clearTimeout(pauseReportTimer.current);
      pauseReportTimer.current = null;
    }
  };

  useEffect(() => {
    clearPauseReport();
    seekableReport.current = null;
    if (seekableTimer.current !== null) {
      clearTimeout(seekableTimer.current);
      seekableTimer.current = null;
    }
  }, [session?.trackId]);

  useEffect(
    () => () => {
      clearPauseReport();
      if (seekableTimer.current !== null) {
        clearTimeout(seekableTimer.current);
      }
    },
    [],
  );

  const scheduleSeekableCheck = (): void => {
    if (seekableTimer.current !== null) {
      clearTimeout(seekableTimer.current);
    }
    seekableTimer.current = setTimeout(() => {
      seekableTimer.current = null;
      const audio = audioRef.current;
      if (!audio || !session) {
        return;
      }
      const seekable = audio.seekable.length > 0;
      if (seekableReport.current === seekable) {
        return;
      }
      seekableReport.current = seekable;
      postToHost({ type: 'audio/seekable', trackId: session.trackId, seekable });
    }, 800);
  };

  const handlePlay = (): void => {
    sessionReadyRef.current = true;
    clearPauseReport();
    if (session) {
      postToHost({ type: 'audio/state', trackId: session.trackId, playing: true });
    }
  };

  const handlePause = (): void => {
    const audio = audioRef.current;
    if (!session || !audio || !sessionReadyRef.current || audio.ended || audio.readyState === 0) {
      return;
    }
    clearPauseReport();
    pauseReportTimer.current = setTimeout(() => {
      pauseReportTimer.current = null;
      if (session) {
        postToHost({ type: 'audio/state', trackId: session.trackId, playing: false });
      }
    }, 300);
  };

  const handleError = (): void => {
    if (!session) {
      return;
    }
    const mediaError = audioRef.current?.error;
    postToHost({
      type: 'audio/error',
      trackId: session.trackId,
      ...(mediaError?.code !== undefined ? { code: mediaError.code } : {}),
      ...(mediaError?.message ? { message: mediaError.message } : {}),
    });
  };

  const handleLoadedMetadata = (): void => {
    sessionReadyRef.current = true;
    scheduleSeekableCheck();
  };

  const resumeAudio = (): void => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    resumeAudioContext();
    void audio
      .play()
      .then(() => setNeedsGesture(false))
      .catch(() => setNeedsGesture(true));
  };

  return html`<div class="flex h-full flex-col overflow-hidden">
    <header class="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
      <div class="flex items-center gap-2 text-accent">
        <${Icon} name="music" size=${18} />
        <h1 class="m-0 text-[12.5px] font-semibold tracking-wide text-fg">Bilibili Music</h1>
      </div>
      <span class="max-w-[45%] truncate text-[11px] text-muted">
        ${state.account?.isLogin ? (state.account.uname ?? '已登录') : '未登录'}
      </span>
    </header>

    <${Tabs}
      items=${TAB_ITEMS.map((item) => ({ id: item.id, label: t(item.label) }))}
      active=${state.tab}
      onChange=${(tab: TabId) => dispatch({ type: 'ui/tab', tab })}
    />

    ${state.error
      ? html`<${ErrorBanner}
          message=${state.error.message}
          onDismiss=${() => dispatch({ type: 'ui/clearError' })}
        />`
      : null}

    <main class="flex min-h-0 flex-1 flex-col overflow-hidden">
      ${state.tab === 'popular'
        ? html`<${PopularView} popular=${state.popular} send=${send} />`
        : null}
      ${state.tab === 'player'
        ? html`<${PlayerView} state=${state} send=${send} analyser=${analyser} />`
        : null}
      ${state.tab === 'search'
        ? html`<${SearchView} search=${state.search} queue=${state.queue} send=${send} />`
        : null}
      ${state.tab === 'recent'
        ? html`<${RecentView} history=${state.library.history ?? []} send=${send} />`
        : null}
      ${state.tab === 'library'
        ? html`<${LibraryView}
            library=${state.library}
            detail=${state.libraryDetail}
            filter=${state.libraryFilter}
            importState=${state.importState}
            syncState=${state.librarySync}
            onFilterChange=${(value: string) => dispatch({ type: 'ui/libraryFilter', value })}
            onDismissImport=${() => dispatch({ type: 'ui/dismissImport' })}
            send=${send}
          />`
        : null}
      ${state.tab === 'settings'
        ? html`<${SettingsView}
            account=${state.account}
            auth=${state.auth}
            cacheStats=${state.cacheStats}
            settingsInfo=${state.settingsInfo}
            send=${send}
            onCloseAuth=${() => {
              dispatch({ type: 'ui/closeAuth' });
              send({ type: 'auth/cancel' });
            }}
          />`
        : null}
    </main>

    ${state.tab !== 'player' && track
      ? html`<${MiniPlayer}
          track=${track}
          playback=${state.playback}
          onOpen=${() => dispatch({ type: 'ui/tab', tab: 'player' })}
          send=${send}
        />`
      : null}

    ${needsGesture
      ? html`<button
          type="button"
          class="fixed bottom-[76px] left-1/2 z-[15] -translate-x-1/2 rounded-full bg-accent px-4 py-2 text-accent-contrast shadow-lg transition-opacity hover:opacity-90"
          onClick=${resumeAudio}
        >
          点击继续播放
        </button>`
      : null}

    <audio
      ref=${audioRef}
      preload="auto"
      crossOrigin="anonymous"
      onTimeUpdate=${handleTimeUpdate}
      onEnded=${handleEnded}
      onPlay=${handlePlay}
      onPause=${handlePause}
      onLoadedMetadata=${handleLoadedMetadata}
      onProgress=${scheduleSeekableCheck}
      onSeeked=${scheduleSeekableCheck}
      onError=${handleError}
    ></audio>

    ${state.comments
      ? html`<${CommentsDialog}
          comments=${state.comments}
          replies=${state.commentReplies}
          post=${state.commentPost}
          send=${send}
          onClose=${() => dispatch({ type: 'ui/closeComments' })}
        />`
      : null}

    ${state.toast
      ? html`<${Toast}
          message=${state.toast.message}
          level=${state.toast.level}
          positionClass=${state.tab === 'player'
            ? 'bottom-[104px]'
            : track
              ? 'bottom-[64px]'
              : 'bottom-3'}
          onDismiss=${() => dispatch({ type: 'ui/dismissToast' })}
        />`
      : null}
  </div>`;
}
