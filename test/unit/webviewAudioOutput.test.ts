import { describe, expect, it } from 'vitest';
import type { HostToWebviewMessage } from '../../shared/protocol';
import { WebviewAudioOutput } from '../../src/webview/webviewAudioOutput';

describe('WebviewAudioOutput', () => {
  it('forwards only messages that the status projection cannot express', async () => {
    const messages: HostToWebviewMessage[] = [];
    const output = new WebviewAudioOutput((message) => messages.push(message));

    await output.play('http://127.0.0.1:1234/media/token', 't1', 'system', 42);
    output.seek(12);
    output.stop();
    output.pause();
    await output.resume();
    output.setVolume(1, true);
    output.setSpeed(2);

    expect(messages).toEqual([
      {
        type: 'playback/session',
        session: {
          trackId: 't1',
          mediaUrl: 'http://127.0.0.1:1234/media/token',
          transcode: 'system',
          startSeconds: 42,
        },
      },
      { type: 'playback/seek', positionSeconds: 12 },
      { type: 'playback/stopped' },
    ]);
  });
});
