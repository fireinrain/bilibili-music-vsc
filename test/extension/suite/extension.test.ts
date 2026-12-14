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
  'bilibiliAudio.favoriteToBilibili',
  'bilibiliAudio.toggleFavorite',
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

  test('persists the color theme setting', async () => {
    await activateExtension();
    const config = vscode.workspace.getConfiguration('bilibiliAudio');
    assert.strictEqual(config.get('colorTheme'), 'auto');
    await config.update('colorTheme', 'ocean', vscode.ConfigurationTarget.Global);
    assert.strictEqual(
      vscode.workspace.getConfiguration('bilibiliAudio').get('colorTheme'),
      'ocean',
    );
    await config.update('colorTheme', undefined, vscode.ConfigurationTarget.Global);
  });
});
