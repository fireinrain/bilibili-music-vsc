import { describe, expect, it } from 'vitest';
import {
  PlaybackOrchestrator,
  type PreparedPlayback,
  type ResolvedPlaybackSource,
} from '../../src/application/playbackOrchestrator';
import type { PlaybackStatus } from '../../src/domain/models';
import { makeItem } from '../fixtures/factories';

function source(trackId: string): ResolvedPlaybackSource {
  return {
    trackId,
    sourceUrl: 'https://upos.example.bilivideo.com/a.m4s',
    requiresTranscode: false,
    seekable: true,
  };
}

function prepared(trackId: string, onDispose: () => void = () => undefined): PreparedPlayback {
  return {
    trackId,
    mediaUrl: `http://127.0.0.1:1234/media/${trackId}`,
    durationSeconds: 120,
    dispose: onDispose,
  };
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('PlaybackOrchestrator', () => {
  it('resolves, opens and reports status transitions', async () => {
    const item = makeItem();
    const session = prepared('track');
    const statuses: Array<[PlaybackStatus, string | null]> = [];
    const preparedEvents: PreparedPlayback[] = [];
    const orchestrator = new PlaybackOrchestrator({
      resolveSource: () => Promise.resolve(source('track')),
      openSession: () => session,
      events: {
        onStatus: (status, trackId) => statuses.push([status, trackId]),
        onPrepared: (value) => preparedEvents.push(value),
      },
    });

    await expect(orchestrator.prepare(item)).resolves.toBe(session);
    expect(statuses.map(([status]) => status)).toEqual(['resolving', 'ready', 'loading']);
    expect(statuses[0]?.[1]).toBe(item.id);
    expect(preparedEvents).toEqual([session]);
  });

  it('re-resolves once when opening the session fails', async () => {
    let resolves = 0;
    let opens = 0;
    const orchestrator = new PlaybackOrchestrator({
      resolveSource: () => {
        resolves += 1;
        return Promise.resolve(source('track'));
      },
      openSession: () => {
        opens += 1;
        if (opens === 1) {
          throw new Error('expired');
        }
        return prepared('track');
      },
    });

    await orchestrator.prepare(makeItem());
    expect(resolves).toBe(2);
    expect(opens).toBe(2);
  });

  it('fails after the second session open error', async () => {
    let resolves = 0;
    let opens = 0;
    const errors: string[] = [];
    const orchestrator = new PlaybackOrchestrator({
      resolveSource: () => {
        resolves += 1;
        return Promise.resolve(source('track'));
      },
      openSession: () => {
        opens += 1;
        throw new Error('expired');
      },
      events: { onError: (error) => errors.push(error.code) },
    });

    await expect(orchestrator.prepare(makeItem())).rejects.toMatchObject({ code: 'UNKNOWN' });
    expect(resolves).toBe(2);
    expect(opens).toBe(2);
    expect(errors).toEqual(['UNKNOWN']);
  });

  it('ignores a late result from a superseded request', async () => {
    const first = deferred<ResolvedPlaybackSource>();
    const itemA = makeItem({ id: 'a' });
    const itemB = makeItem({ id: 'b' });
    const orchestrator = new PlaybackOrchestrator({
      resolveSource: (item) =>
        item.id === 'a' ? first.promise : Promise.resolve(source('b')),
      openSession: (resolved) => prepared(resolved.trackId),
    });

    const pendingA = orchestrator.prepare(itemA);
    await orchestrator.prepare(itemB);
    first.resolve(source('a'));

    await expect(pendingA).rejects.toMatchObject({ code: 'PLAYBACK_ABORTED' });
  });

  it('passes a start position to the session', async () => {
    const received: ResolvedPlaybackSource[] = [];
    const orchestrator = new PlaybackOrchestrator({
      resolveSource: () => Promise.resolve(source('track')),
      openSession: (resolved) => {
        received.push(resolved);
        return prepared('track');
      },
    });
    await orchestrator.prepare(makeItem(), { startSeconds: 42 });
    expect(received[0]?.startSeconds).toBe(42);
  });

  it('disposes the active prepared session', async () => {    let disposed = 0;
    const orchestrator = new PlaybackOrchestrator({
      resolveSource: () => Promise.resolve(source('track')),
      openSession: () => prepared('track', () => {
        disposed += 1;
      }),
    });
    await orchestrator.prepare(makeItem());
    orchestrator.dispose();
    expect(disposed).toBe(1);
  });

  it('notifies webview audio events', async () => {
    const orchestrator = new PlaybackOrchestrator({
      resolveSource: () => Promise.resolve(source('track')),
      openSession: () => prepared('track'),
    });
    await orchestrator.prepare(makeItem());
    expect(orchestrator.notify('started')).toBe('playing');
    expect(orchestrator.notify('pause')).toBe('paused');
    expect(orchestrator.notify('ended')).toBe('ended');
  });
});
