import * as vscode from 'vscode';
import {
  parseWebviewMessage,
  type HostToWebviewMessage,
  type PlayerCommand,
} from '../../shared/protocol';
import { renderPlayerHtml } from './html';

export interface PlayerViewHandlers {
  onCommand(command: PlayerCommand): void | Promise<void>;
  onAudioEnded(trackId: string): void | Promise<void>;
  onAudioError(trackId: string, code?: number, message?: string): void;
  onAudioTimeUpdate(trackId: string, positionSeconds: number, durationSeconds: number): void;
  onAudioState(trackId: string, playing: boolean): void;
  onAudioSeekable(trackId: string, seekable: boolean): void;
  onWasmFallback(trackId: string): void | Promise<void>;
  onReady(): void | Promise<void>;
}

const CONTEXT_KEY = 'bilibiliAudio.playerActive';

export class PlayerViewProvider implements vscode.WebviewViewProvider {
  static readonly viewType = 'bilibiliAudio.playerView';

  private readonly extensionUri: vscode.Uri;
  private readonly handlers: PlayerViewHandlers;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly readyPromise: Promise<void>;
  private resolveReady: () => void = () => undefined;
  private view: vscode.WebviewView | null = null;
  private visible = false;

  constructor(extensionUri: vscode.Uri, handlers: PlayerViewHandlers) {
    this.extensionUri = extensionUri;
    this.handlers = handlers;
    this.readyPromise = new Promise<void>((resolve) => {
      this.resolveReady = resolve;
    });
  }

  async reveal(): Promise<void> {
    await vscode.commands.executeCommand(`${PlayerViewProvider.viewType}.focus`);
    await this.readyPromise;
  }

  /** Opens the sidebar on the player, or closes it when already visible. */
  async toggle(): Promise<void> {
    if (this.visible) {
      await vscode.commands.executeCommand('workbench.action.closeSidebar');
      return;
    }
    await this.reveal();
  }

  post(message: HostToWebviewMessage): void {
    void this.view?.webview.postMessage(message);
  }

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    this.visible = webviewView.visible;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview')],
    };
    webviewView.webview.html = renderPlayerHtml(webviewView.webview, this.extensionUri);

    this.disposables.push(
      webviewView.onDidChangeVisibility(() => {
        this.visible = webviewView.visible;
      }),
    );
    this.disposables.push(
      webviewView.webview.onDidReceiveMessage((raw: unknown) => {
        void this.route(raw);
      }),
    );
    this.disposables.push(
      webviewView.onDidDispose(() => {
        this.view = null;
      }),
    );

    void vscode.commands.executeCommand('setContext', CONTEXT_KEY, true);
    this.resolveReady();
    webviewView.onDidDispose(() => {
      void vscode.commands.executeCommand('setContext', CONTEXT_KEY, false);
    });
  }

  dispose(): void {
    for (const disposable of this.disposables.splice(0)) {
      disposable.dispose();
    }
  }

  private async route(raw: unknown): Promise<void> {
    const message = parseWebviewMessage(raw);
    if (!message) {
      return;
    }
    switch (message.type) {
      case 'webview/ready':
        await this.handlers.onReady();
        return;
      case 'command':
        await this.handlers.onCommand(message.command);
        return;
      case 'audio/ended':
        await this.handlers.onAudioEnded(message.trackId);
        return;
      case 'audio/error':
        this.handlers.onAudioError(message.trackId, message.code, message.message);
        return;
      case 'audio/timeupdate':
        this.handlers.onAudioTimeUpdate(
          message.trackId,
          message.positionSeconds,
          message.durationSeconds,
        );
        return;
      case 'audio/state':
        this.handlers.onAudioState(message.trackId, message.playing);
        return;
      case 'audio/seekable':
        this.handlers.onAudioSeekable(message.trackId, message.seekable);
        return;
      case 'audio/volumechange':
        return;
      case 'audio/wasmFallback':
        await this.handlers.onWasmFallback(message.trackId);
        return;
    }
  }
}
