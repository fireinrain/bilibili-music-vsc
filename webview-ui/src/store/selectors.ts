import type { WebviewState } from './state';

export function currentTrack(state: WebviewState) {
  if (state.queue.currentIndex === null) {
    return null;
  }
  return state.queue.items[state.queue.currentIndex] ?? null;
}

export function isPlaying(state: WebviewState): boolean {
  return state.playback.status === 'playing';
}

export function progressPercent(state: WebviewState): number {
  const duration = state.playback.durationSeconds;
  if (!duration || duration <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, (state.playback.positionSeconds / duration) * 100));
}
