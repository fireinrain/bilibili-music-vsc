import type { PlaybackStatus } from './models';

export type PlaybackEvent =
  | 'resolve'
  | 'resolved'
  | 'load'
  | 'started'
  | 'progress'
  | 'pause'
  | 'ended'
  | 'fail'
  | 'reset';

const TRANSITIONS: Record<PlaybackStatus, Partial<Record<PlaybackEvent, PlaybackStatus>>> = {
  idle: { resolve: 'resolving', reset: 'idle' },
  resolving: { resolved: 'ready', fail: 'error', reset: 'idle' },
  ready: { load: 'loading', fail: 'error', reset: 'idle' },
  loading: { started: 'playing', progress: 'buffering', fail: 'error', reset: 'idle' },
  playing: {
    progress: 'buffering',
    pause: 'paused',
    ended: 'ended',
    fail: 'error',
    reset: 'idle',
  },
  paused: { started: 'playing', ended: 'ended', fail: 'error', reset: 'idle' },
  buffering: { started: 'playing', pause: 'paused', fail: 'error', reset: 'idle' },
  ended: { resolve: 'resolving', reset: 'idle' },
  error: { resolve: 'resolving', reset: 'idle' },
};

/**
 * Returns the next status, or null when the event is not legal for the current status.
 * Illegal events are ignored rather than thrown so late events from a stale audio
 * session can never crash the extension host.
 */
export function nextPlaybackStatus(
  current: PlaybackStatus,
  event: PlaybackEvent,
): PlaybackStatus | null {
  return TRANSITIONS[current][event] ?? null;
}

export class PlaybackStateMachine {
  private statusValue: PlaybackStatus = 'idle';
  private sessionValue = 0;

  get status(): PlaybackStatus {
    return this.statusValue;
  }

  get sessionId(): number {
    return this.sessionValue;
  }

  beginSession(): number {
    this.sessionValue += 1;
    this.statusValue = 'idle';
    return this.sessionValue;
  }

  /**
   * Events from an older session are ignored. Returns the resulting status.
   */
  dispatch(sessionId: number, event: PlaybackEvent): PlaybackStatus {
    if (sessionId !== this.sessionValue) {
      return this.statusValue;
    }
    const next = nextPlaybackStatus(this.statusValue, event);
    if (next !== null) {
      this.statusValue = next;
    }
    return this.statusValue;
  }
}
