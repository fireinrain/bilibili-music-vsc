import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  FfmpegTranscoder,
  type FfmpegChild,
  type FfmpegSpawnOptions,
} from '../../src/playback/ffmpegTranscoder';

class FakeChild implements FfmpegChild {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  killed: Array<NodeJS.Signals | undefined> = [];
  private exitListener:
    | ((code: number | null, signal: NodeJS.Signals | null) => void)
    | null = null;

  kill(signal?: NodeJS.Signals): boolean {
    this.killed.push(signal);
    return true;
  }

  onExit(listener: (code: number | null, signal: NodeJS.Signals | null) => void): void {
    this.exitListener = listener;
  }

  emitExit(code: number | null): void {
    this.exitListener?.(code, null);
  }
}

function nextTick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('FfmpegTranscoder', () => {
  it('spawns ffmpeg with safe audio-only arguments', () => {
    const calls: Array<{ command: string; args: readonly string[]; options: FfmpegSpawnOptions }> =
      [];
    const child = new FakeChild();
    const transcoder = new FfmpegTranscoder({
      ffmpegPath: '/usr/bin/ffmpeg',
      spawnImpl: (command, args, options) => {
        calls.push({ command, args, options });
        return child;
      },
    });

    const streams = transcoder.start();
    expect(streams.stdin).toBe(child.stdin);
    expect(streams.stdout).toBe(child.stdout);
    expect(calls[0]?.command).toBe('/usr/bin/ffmpeg');
    expect(calls[0]?.options.shell).toBe(false);
    expect(calls[0]?.args).toContain('-vn');
    expect(calls[0]?.args).toContain('pipe:0');
    expect(calls[0]?.args).toContain('pipe:1');
  });

  it('sanitizes stderr and reports it', async () => {
    const child = new FakeChild();
    const messages: string[] = [];
    const transcoder = new FfmpegTranscoder({
      ffmpegPath: 'ffmpeg',
      spawnImpl: () => child,
      onStderr: (text) => messages.push(text),
    });
    transcoder.start();
    child.stderr.write('open https://secret.example/x Cookie: SESSDATA=xyz\n');
    await nextTick();
    expect(transcoder.stderr).not.toContain('secret.example');
    expect(transcoder.stderr).not.toContain('xyz');
    expect(messages.length).toBeGreaterThan(0);
  });

  it('reports the exit code', () => {
    const child = new FakeChild();
    const exits: Array<number | null> = [];
    const transcoder = new FfmpegTranscoder({
      ffmpegPath: 'ffmpeg',
      spawnImpl: () => child,
      onExit: (code) => exits.push(code),
    });
    transcoder.start();
    child.emitExit(1);
    expect(exits).toEqual([1]);
    expect(transcoder.running).toBe(false);
  });

  it('kills the process once on dispose', () => {
    const child = new FakeChild();
    const transcoder = new FfmpegTranscoder({
      ffmpegPath: 'ffmpeg',
      spawnImpl: () => child,
    });
    transcoder.start();
    transcoder.dispose();
    transcoder.dispose();
    expect(child.killed).toEqual(['SIGTERM']);
  });

  it('maps spawn failures', () => {
    const transcoder = new FfmpegTranscoder({
      ffmpegPath: 'ffmpeg',
      spawnImpl: () => {
        throw new Error('ENOENT');
      },
    });
    expect(() => transcoder.start()).toThrow(/启动失败/);
  });
});
