import { spawn } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { PlayerError } from '../domain/errors';
import {
  buildFfmpegTranscodeArgs,
  sanitizeFfmpegStderr,
  type FfmpegTranscodeOptions,
} from './ffmpegArgs';

export interface FfmpegChild {
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  kill(signal?: NodeJS.Signals): boolean;
  onExit(listener: (code: number | null, signal: NodeJS.Signals | null) => void): void;
}

export interface FfmpegSpawnOptions {
  shell: false;
  stdio: ['pipe', 'pipe', 'pipe'];
  windowsHide: boolean;
}

export type FfmpegSpawn = (
  command: string,
  args: readonly string[],
  options: FfmpegSpawnOptions,
) => FfmpegChild;

const defaultSpawn: FfmpegSpawn = (command, args, options) => {
  const child = spawn(command, [...args], options);
  return {
    stdin: child.stdin,
    stdout: child.stdout,
    stderr: child.stderr,
    kill: (signal) => child.kill(signal),
    onExit: (listener) => {
      child.once('exit', listener);
    },
  };
};

export interface FfmpegTranscoderOptions {
  ffmpegPath: string;
  spawnImpl?: FfmpegSpawn;
  maxStderrLength?: number;
  onStderr?: (text: string) => void;
  onExit?: (code: number | null, signal: NodeJS.Signals | null) => void;
  transcodeOptions?: import('./ffmpegArgs').FfmpegTranscodeOptions;
}

export interface FfmpegStreams {
  stdin: Writable;
  stdout: Readable;
}

export class FfmpegTranscoder {
  private readonly ffmpegPath: string;
  private readonly spawnImpl: FfmpegSpawn;
  private readonly maxStderrLength: number;
  private readonly onStderr: ((text: string) => void) | undefined;
  private readonly onExit:
    | ((code: number | null, signal: NodeJS.Signals | null) => void)
    | undefined;
  private readonly transcodeOptions: FfmpegTranscodeOptions | undefined;

  private child: FfmpegChild | null = null;
  private stderrBuffer = '';
  private disposed = false;

  constructor(options: FfmpegTranscoderOptions) {
    this.ffmpegPath = options.ffmpegPath;
    this.spawnImpl = options.spawnImpl ?? defaultSpawn;
    this.maxStderrLength = options.maxStderrLength ?? 4096;
    this.onStderr = options.onStderr;
    this.onExit = options.onExit;
    this.transcodeOptions = options.transcodeOptions;
  }

  get stderr(): string {
    return this.stderrBuffer;
  }

  get running(): boolean {
    return this.child !== null;
  }

  start(): FfmpegStreams {
    if (this.disposed) {
      throw new PlayerError('FFMPEG_START_FAILED', '转码器已释放。');
    }
    if (this.child) {
      throw new PlayerError('FFMPEG_START_FAILED', 'FFmpeg 已在运行。');
    }

    let child: FfmpegChild;
    try {
      child = this.spawnImpl(this.ffmpegPath, buildFfmpegTranscodeArgs(this.transcodeOptions), {
        shell: false,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (error) {
      throw new PlayerError('FFMPEG_START_FAILED', 'FFmpeg 启动失败。', { cause: error });
    }

    this.child = child;
    child.stderr.on('data', (chunk: Buffer | string) => {
      this.stderrBuffer = sanitizeFfmpegStderr(
        this.stderrBuffer + chunk.toString(),
        this.maxStderrLength,
      );
      this.onStderr?.(this.stderrBuffer);
    });
    child.onExit((code, signal) => {
      if (this.child === child) {
        this.child = null;
      }
      this.onExit?.(code, signal);
    });

    return { stdin: child.stdin, stdout: child.stdout };
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const child = this.child;
    this.child = null;
    child?.kill('SIGTERM');
  }
}
