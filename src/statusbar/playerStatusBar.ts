import * as vscode from 'vscode';
import type { PlayerView } from '../application/playerController';
import { truncateText } from '../domain/format';

export interface StatusBarSettings {
  showTrack: boolean;
  showControls: boolean;
  showLyrics: boolean;
}

/** Track info (optionally the active lyric) plus optional transport controls. */
export class PlayerStatusBar implements vscode.Disposable {
  private readonly trackItem: vscode.StatusBarItem;
  private readonly previousItem: vscode.StatusBarItem;
  private readonly playPauseItem: vscode.StatusBarItem;
  private readonly nextItem: vscode.StatusBarItem;

  private settings: StatusBarSettings = {
    showTrack: true,
    showControls: true,
    showLyrics: false,
  };
  private trackTitle: string | null = null;
  private trackAuthor = '';
  private lyricLine: string | null = null;

  constructor() {
    // All items share one priority so no other extension can slot between them.
    this.trackItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.trackItem.name = 'Bilibili Music';
    this.trackItem.command = 'bilibiliAudio.togglePlayer';

    this.previousItem = createControl(100, 'bilibiliAudio.previous', '$(chevron-left)', '上一首');
    this.playPauseItem = createControl(100, 'bilibiliAudio.playPause', '$(play)', '播放');
    this.nextItem = createControl(100, 'bilibiliAudio.next', '$(chevron-right)', '下一首');

    this.applySettings(this.settings);
    this.renderTrack();
  }

  applySettings(settings: StatusBarSettings): void {
    this.settings = settings;
    toggle(this.trackItem, settings.showTrack);
    toggle(this.previousItem, settings.showControls);
    toggle(this.playPauseItem, settings.showControls);
    toggle(this.nextItem, settings.showControls);
    this.renderTrack();
  }

  update(view: PlayerView): void {
    const track = view.queue.currentItem;
    this.trackTitle = track ? (track.songTitle ?? track.title) : null;
    this.trackAuthor = track?.author ?? '';

    const playing = view.status === 'playing';
    this.playPauseItem.text = playing ? '$(debug-pause)' : '$(play)';
    this.playPauseItem.tooltip = playing ? '暂停' : '播放';
    this.renderTrack();
  }

  updateLyrics(line: string | null): void {
    const normalized = line?.trim() || null;
    if (normalized === this.lyricLine) {
      return;
    }
    this.lyricLine = normalized;
    this.renderTrack();
  }

  dispose(): void {
    this.trackItem.dispose();
    this.previousItem.dispose();
    this.playPauseItem.dispose();
    this.nextItem.dispose();
  }

  private renderTrack(): void {
    if (!this.trackTitle) {
      this.trackItem.text = '$(play-circle) Bilibili Music';
      this.trackItem.tooltip = '打开/收起 Bilibili Music 侧边栏';
      return;
    }

    if (this.settings.showLyrics && this.lyricLine) {
      this.trackItem.text = `$(play-circle) ${truncateText(this.lyricLine, 24, '...')}`;
      this.trackItem.tooltip = `${this.trackTitle}\n${this.lyricLine}\n点击打开/收起侧边栏`;
      return;
    }

    this.trackItem.text = `$(play-circle) ${truncateText(this.trackTitle, 12, '...')}`;
    const author = this.trackAuthor ? `\n${this.trackAuthor}` : '';
    this.trackItem.tooltip = `${this.trackTitle}${author}\n点击打开/收起侧边栏`;
  }
}

function createControl(
  priority: number,
  command: string,
  text: string,
  tooltip: string,
): vscode.StatusBarItem {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, priority);
  item.command = command;
  item.text = text;
  item.tooltip = tooltip;
  return item;
}

function toggle(item: vscode.StatusBarItem, visible: boolean): void {
  if (visible) {
    item.show();
  } else {
    item.hide();
  }
}
