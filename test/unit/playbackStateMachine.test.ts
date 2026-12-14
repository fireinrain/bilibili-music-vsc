import { describe, expect, it } from 'vitest';
import {
  PlaybackStateMachine,
  nextPlaybackStatus,
} from '../../src/domain/playbackStateMachine';

describe('playback transitions', () => {
  it('walks the happy path', () => {
    expect(nextPlaybackStatus('idle', 'resolve')).toBe('resolving');
    expect(nextPlaybackStatus('resolving', 'resolved')).toBe('ready');
    expect(nextPlaybackStatus('ready', 'load')).toBe('loading');
    expect(nextPlaybackStatus('loading', 'started')).toBe('playing');
    expect(nextPlaybackStatus('playing', 'pause')).toBe('paused');
    expect(nextPlaybackStatus('paused', 'started')).toBe('playing');
    expect(nextPlaybackStatus('playing', 'ended')).toBe('ended');
  });

  it('returns null for illegal transitions', () => {
    expect(nextPlaybackStatus('idle', 'started')).toBeNull();
    expect(nextPlaybackStatus('ended', 'pause')).toBeNull();
    expect(nextPlaybackStatus('error', 'ended')).toBeNull();
  });

  it('allows recovery from ended and error', () => {
    expect(nextPlaybackStatus('ended', 'resolve')).toBe('resolving');
    expect(nextPlaybackStatus('error', 'resolve')).toBe('resolving');
  });
});

describe('PlaybackStateMachine', () => {
  it('ignores events from an old session', () => {
    const machine = new PlaybackStateMachine();
    const first = machine.beginSession();
    machine.dispatch(first, 'resolve');
    machine.dispatch(first, 'resolved');

    const second = machine.beginSession();
    expect(machine.status).toBe('idle');
    machine.dispatch(second, 'resolve');
    expect(machine.status).toBe('resolving');

    // A late event from the first session must not change the new one.
    machine.dispatch(first, 'resolved');
    expect(machine.status).toBe('resolving');
  });

  it('ignores illegal events without throwing', () => {
    const machine = new PlaybackStateMachine();
    const session = machine.beginSession();
    expect(machine.dispatch(session, 'started')).toBe('idle');
  });
});
