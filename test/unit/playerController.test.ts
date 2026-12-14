import { describe, expect, it } from 'vitest';
import {
  PlayerController,
  type AudioOutput,
  type PlayerView,
} from '../../src/application/playerController';
import type { PreparedPlayback, PlaybackPreparer } from '../../src/application/playbackOrchestrator';
import type { PlayableItem } from '../../src/domain/models';
import { QueueService, type QueueStateSource } from '../../src/application/queueService';
import { PlayerError } from '../../src/domain/errors';
import { defaultPlayerState, type PersistedPlayerState } from '../../src/storage/schema';
import { makeItem } from '../fixtures/factories';

class FakeSource implements QueueStateSource {
  snapshot: PersistedPlayerState = defaultPlayerState();
  update(mutator: (current: PersistedPlayerState) => PersistedPlayerState): PersistedPlayerState {
    this.snapshot = mutator(this.snapshot);
    return this.snapshot;
  }
}

class FakeOutput implements AudioOutput {
  played: string[] = [];
  paused = 0;
  resumed = 0;
  stopped = 0;
  seeks: number[] = [];
  volumes: Array<[number, boolean]> = [];
  speeds: number[] = [];

  play(mediaUrl: string, trackId: string, _transcode?: 'wasm' | 'system' | 'none'): Promise<void> {
    this.played.push(`${trackId}:${mediaUrl}`);
    return Promise.resolve();
  }
  pause(): void {
    this.paused += 1;
  }
  resume(): Promise<void> {
    this.resumed += 1;
    return Promise.resolve();
  }
  stop(): void {
    this.stopped += 1;
  }
  seek(seconds: number): void {
    this.seeks.push(seconds);
  }
  setVolume(volume: number, muted: boolean): void {
    this.volumes.push([volume, muted]);
  }
  setSpeed(speed: number): void {
    this.speeds.push(speed);
  }
}

class FakePreparer implements PlaybackPreparer {
  prepared: PreparedPlayback = {
    trackId: 'track',
    mediaUrl: 'http://127.0.0.1:1234/media/token',
    durationSeconds: 120,
    dispose: () => {
      this.disposed += 1;
    },
  };
  error: Error | null = null;
  disposed = 0;

  prepareCalls: Array<{ startSeconds?: number }> = [];

  prepare(
    _item: PlayableItem,
    options: { startSeconds?: number } = {},
  ): Promise<PreparedPlayback> {
    this.prepareCalls.push(options);
    return this.error ? Promise.reject(this.error) : Promise.resolve(this.prepared);
  }

  dispose(): void {
    this.disposed += 1;
  }
}

function setup(
  initial: { volume?: number; muted?: boolean; speed?: number } = {},
  hooks: {
    resumePosition?: (item: PlayableItem) => number | undefined;
    onTrackCompleted?: (itemId: string) => void;
  } = {},
): {
  controller: PlayerController;
  output: FakeOutput;
  preparer: FakePreparer;
  service: QueueService;
  views: PlayerView[];
  saved: Array<[number, boolean, number]>;
  started: string[];
} {
  const source = new FakeSource();
  const service = new QueueService(source);
  const [a, b] = [makeItem(), makeItem()];
  service.add(a);
  service.add(b);

  const output = new FakeOutput();
  const preparer = new FakePreparer();
  const views: PlayerView[] = [];
  const saved: Array<[number, boolean, number]> = [];
  const started: string[] = [];
  const controller = new PlayerController({
    queue: service,
    preparer,
    output,
    initial,
    onChange: (view) => views.push(view),
    onTrackStarted: (item) => started.push(item.id),
    resumePosition: hooks.resumePosition,
    onTrackCompleted: hooks.onTrackCompleted,
    preferences: { save: (volume, muted, speed) => saved.push([volume, muted, speed]) },
  });
  return { controller, output, preparer, service, views, saved, started };
}

describe('PlayerController', () => {
  it('plays the current track and applies volume/speed', async () => {
    const { controller, output } = setup({ volume: 0.4, speed: 1.5 });
    await controller.playTrack(0);
    expect(output.played).toEqual(['track:http://127.0.0.1:1234/media/token']);
    expect(output.volumes).toEqual([[0.4, false]]);
    expect(output.speeds).toEqual([1.5]);
    expect(controller.view.status).toBe('playing');
    expect(controller.view.durationSeconds).toBe(120);
  });

  it('starts playback from the play button when nothing is playing yet', async () => {
    const { controller, output, service } = setup();
    service.play(0);
    await controller.toggle();
    expect(output.played).toHaveLength(1);
    expect(controller.view.status).toBe('playing');
  });

  it('starts the first item when the queue has no current item', async () => {
    const { controller, output } = setup();
    await controller.toggle();
    expect(output.played).toHaveLength(1);
    expect(controller.view.queue.currentIndex).toBe(0);
  });

  it('unmutes when the volume is raised', () => {
    const { controller } = setup();
    controller.toggleMute();
    expect(controller.view.muted).toBe(true);
    controller.setVolume(0.5);
    expect(controller.view.muted).toBe(false);
    expect(controller.view.volume).toBe(0.5);
  });

  it('pauses and resumes', async () => {
    const { controller, output } = setup();
    await controller.playTrack(0);
    controller.pause();
    expect(output.paused).toBe(1);
    expect(controller.view.status).toBe('paused');
    await controller.toggle();
    expect(output.resumed).toBe(1);
    expect(controller.view.status).toBe('playing');
  });

  it('advances to the next queue item', async () => {
    const { controller, service } = setup();
    await controller.playTrack(0);
    await controller.next();
    expect(service.view.currentIndex).toBe(1);
    expect(controller.view.status).toBe('playing');
  });

  it('repeats the same item in single-repeat mode on ended', async () => {
    const { controller, service, output } = setup();
    service.setMode('singleRepeat');
    await controller.playTrack(0);
    await controller.onEnded();
    expect(service.view.currentIndex).toBe(0);
    expect(output.played).toHaveLength(2);
  });

  it('wraps to the first item at the end of a sequence', async () => {
    const { controller, service } = setup();
    await controller.playTrack(1);
    await controller.onEnded();
    expect(service.view.currentIndex).toBe(0);
  });

  it('reports preparation errors', async () => {
    const { controller, preparer } = setup();
    preparer.error = new Error('boom');
    await controller.playTrack(0);
    expect(controller.view.status).toBe('error');
    expect(controller.view.errorMessage).toBe('boom');
  });

  it('ignores aborted preparation errors', async () => {
    const { controller, preparer } = setup();
    preparer.error = new PlayerError('PLAYBACK_ABORTED', 'cancelled');
    await controller.playTrack(0);
    expect(controller.view.status).not.toBe('error');
  });

  it('resumes a saved position', async () => {
    const { controller, preparer } = setup({}, { resumePosition: () => 42 });
    await controller.playTrack(0);
    expect(preparer.prepareCalls.at(-1)).toEqual({ startSeconds: 42 });
    expect(controller.view.positionSeconds).toBe(42);
  });

  it('reports completed tracks', async () => {
    const completed: string[] = [];
    const { controller } = setup({}, { onTrackCompleted: (itemId) => completed.push(itemId) });
    await controller.playTrack(0);
    await controller.onEnded();
    expect(completed).toHaveLength(1);
  });

  it('restarts transcoding from the seek target', async () => {
    const { controller, preparer, output } = setup();
    preparer.prepared = { ...preparer.prepared, transcode: 'system', seekable: false };
    await controller.playTrack(0);
    expect(controller.view.canSeek).toBe(true);

    controller.seek(30);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(preparer.prepareCalls.at(-1)).toEqual({ startSeconds: 30 });
    expect(output.played).toHaveLength(2);
    expect(controller.view.positionSeconds).toBe(30);
  });

  it('honors runtime seekability reports', async () => {
    const { controller, preparer } = setup();
    await controller.playTrack(0);
    controller.setSeekable(false);
    expect(controller.view.canSeek).toBe(false);
    controller.setSeekable(true);
    expect(controller.view.canSeek).toBe(true);

    preparer.prepared = { ...preparer.prepared, seekable: false };
    await controller.playTrack(0);
    controller.setSeekable(true);
    expect(controller.view.canSeek).toBe(false);
  });

  it('tracks time updates and clamps seeks', async () => {
    const { controller, output } = setup();
    await controller.playTrack(0);
    controller.onTimeUpdate(30, 100);
    expect(controller.view.positionSeconds).toBe(30);
    expect(controller.view.durationSeconds).toBe(100);

    controller.seek(200);
    controller.seek(-5);
    expect(output.seeks).toEqual([100, 0]);
  });

  it('reflects the real audio state', async () => {
    const { controller } = setup();
    await controller.playTrack(0);
    controller.markPaused();
    expect(controller.view.status).toBe('paused');
    controller.markPlaying();
    expect(controller.view.status).toBe('playing');

    controller.markPaused();
    controller.markPaused();
    expect(controller.view.status).toBe('paused');
  });

  it('notifies when a track starts', async () => {    const { controller, started } = setup();
    await controller.playTrack(0);
    expect(started).toHaveLength(1);
    await controller.resume();
    expect(started).toHaveLength(1);
    await controller.playTrack(1);
    expect(started).toHaveLength(2);
  });

  it('disables seeking when the source is not seekable', async () => {
    const { controller, output, preparer } = setup();
    preparer.prepared = { ...preparer.prepared, seekable: false };
    await controller.playTrack(0);
    controller.seek(30);
    expect(output.seeks).toEqual([]);
    expect(controller.view.canSeek).toBe(false);
  });

  it('clamps volume, toggles mute and persists preferences', () => {
    const { controller, output, saved } = setup();
    controller.setVolume(5);
    expect(controller.view.volume).toBe(1);
    controller.toggleMute();
    expect(controller.view.muted).toBe(true);
    controller.setSpeed(99);
    expect(controller.view.speed).toBe(4);

    expect(output.volumes.at(-1)).toEqual([1, true]);
    expect(output.speeds.at(-1)).toBe(4);
    expect(saved.at(-1)).toEqual([1, true, 4]);
  });

  it('stops and disposes resources', async () => {
    const { controller, output, preparer } = setup();
    await controller.playTrack(0);
    controller.stop();
    expect(output.stopped).toBe(1);
    expect(controller.view.status).toBe('idle');
    controller.dispose();
    expect(output.stopped).toBe(2);
    expect(preparer.disposed).toBe(1);
  });

  it('changes the queue mode', () => {
    const { controller, service } = setup();
    controller.setMode('shuffle');
    expect(service.view.mode).toBe('shuffle');
  });

  it('emits a view on every state change', async () => {
    const { controller, views } = setup();
    await controller.playTrack(0);
    expect(views.at(-1)?.status).toBe('playing');
  });
});
