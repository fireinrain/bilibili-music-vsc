import * as assert from 'node:assert';
import * as vscode from 'vscode';

const EXTENSION_ID = 'bilibili-music.bilibili-music-vsc';

const EXPECTED_COMMANDS = [
  'bilibiliAudio.openPlayer',
  'bilibiliAudio.togglePlayer',
  'bilibiliAudio.addByUrl',
  'bilibiliAudio.addAndPlay',
  'bilibiliAudio.playPause',
  'bilibiliAudio.play',
  'bilibiliAudio.pause',
  'bilibiliAudio.next',
  'bilibiliAudio.previous',
  'bilibiliAudio.clearQueue',
  'bilibiliAudio.setCookie',
  'bilibiliAudio.testCookie',
  'bilibiliAudio.clearCookie',
  'bilibiliAudio.loginQr',
  'bilibiliAudio.logout',
  'bilibiliAudio.search',
  'bilibiliAudio.syncFavorites',
  'bilibiliAudio.importPlaylist',
  'bilibiliAudio.toggleFavorite',
  'bilibiliAudio.favoriteToBilibili',
  'bilibiliAudio.setSleepTimer',
  'bilibiliAudio.openSettings',
  'bilibiliAudio.diagnostics',
];

async function activateExtension(): Promise<vscode.Extension<unknown>> {
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(extension, 'extension should be discoverable');
  await extension.activate();
  return extension;
}

suite('Extension', () => {
  test('registers every contributed command', async () => {
    await activateExtension();
    const commands = await vscode.commands.getCommands(true);
    for (const command of EXPECTED_COMMANDS) {
      assert.ok(commands.includes(command), `missing command: ${command}`);
    }
  });

  test('opens the player view', async () => {
    await activateExtension();
    await vscode.commands.executeCommand('bilibiliAudio.openPlayer');
  });
});
