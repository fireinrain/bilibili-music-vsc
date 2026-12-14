import type { AudioOutput } from '../application/playerController';
import type { HostToWebviewMessage } from '../../shared/protocol';

/**
 * Audio element lives in the webview. Status/volume/speed are pushed by the
 * controller through playback/status, so this adapter only forwards commands
 * that the status projection cannot express.
 */
export class WebviewAudioOutput implements AudioOutput {
  private readonly post: (message: HostToWebviewMessage) => void;

  constructor(post: (message: HostToWebviewMessage) => void) {
    this.post = post;
  }

  play(
    mediaUrl: string,
    trackId: string,
    transcode?: 'wasm' | 'system' | 'none',
    startSeconds?: number,
  ): Promise<void> {
    this.post({
      type: 'playback/session',
      session: {
        trackId,
        mediaUrl,
        ...(transcode ? { transcode } : {}),
        ...(startSeconds !== undefined && startSeconds > 0 ? { startSeconds } : {}),
      },
    });
    return Promise.resolve();
  }

  pause(): void {
    // Driven by the playback/status message.
  }

  resume(): Promise<void> {
    // Driven by the playback/status message.
    return Promise.resolve();
  }

  stop(): void {
    this.post({ type: 'playback/stopped' });
  }

  seek(seconds: number): void {
    this.post({ type: 'playback/seek', positionSeconds: seconds });
  }

  setVolume(_volume: number, _muted: boolean): void {
    // Driven by the playback/status message.
  }

  setSpeed(_speed: number): void {
    // Driven by the playback/status message.
  }
}
