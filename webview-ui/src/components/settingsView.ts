import { html } from 'htm/preact';
import { useState } from 'preact/hooks';
import type {
  AccountView,
  AudioQualityView,
  AuthQrView,
  PlayerCommand,
  SettingsStateView,
  SleepTimerView,
} from '../../../shared/protocol';
import { formatBytes } from '../../../shared/bytes';
import { formatRemaining, useSleepTimerRemaining } from '../store/sleepTimer';
import { AuthDialog } from './authDialog';
import { Icon } from './icons';
import { IconButton, TextButton } from './common';

const QUALITY_OPTIONS: ReadonlyArray<{ value: AudioQualityView; label: string }> = [
  { value: 'auto', label: '自动（最高可用）' },
  { value: 'hires', label: 'Hi-Res' },
  { value: 'k192', label: '192K' },
  { value: 'k132', label: '132K' },
];

const FFMPEG_SOURCE_LABELS: Readonly<Record<string, string>> = {
  configured: '自定义路径',
  path: '系统 PATH',
  managed: '扩展托管',
};

function toQuality(value: string): AudioQualityView {
  if (value === 'hires' || value === 'k192' || value === 'k132') {
    return value;
  }
  return 'auto';
}

function SectionTitle(props: { children: unknown }) {
  return html`<header class="my-2.5 mb-1.5 flex items-center justify-between gap-2">
    <h2 class="m-0 text-[11px] font-semibold uppercase tracking-wider text-muted">
      ${props.children}
    </h2>
  </header>`;
}

function CheckboxRow(props: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return html`<div class="flex items-center justify-between gap-2 py-1 text-xs">
    <span>${props.label}</span>
    <input
      type="checkbox"
      class="accent-accent"
      aria-label=${props.label}
      checked=${props.checked}
      onChange=${(event: Event) =>
        props.onChange((event.currentTarget as HTMLInputElement).checked)}
    />
  </div>`;
}

function SleepTimerCountdown(props: { endsAt: number; onCancel: () => void }) {
  const remaining = useSleepTimerRemaining(props.endsAt);
  return html`<div class="flex items-center gap-1 text-[11px] text-muted">
    <${Icon} name="sleep" size=${12} />
    <span class="tabular-nums">${formatRemaining(remaining)}</span>
    <${TextButton} label="取消" icon="close" onClick=${props.onCancel} />
  </div>`;
}

export function SettingsView(props: {
  account: AccountView | null;
  auth: AuthQrView | null;
  cacheStats: { sizeBytes: number; limitBytes: number; count: number } | null;
  settingsInfo: SettingsStateView | null;
  sleepTimer: SleepTimerView | null;
  send: (command: PlayerCommand) => void;
  onCloseAuth: () => void;
}) {
  const [customMinutes, setCustomMinutes] = useState('30');
  const loggedIn = props.account?.isLogin === true;
  return html`<section
    class="bm-settings flex flex-1 flex-col overflow-y-auto p-3.5 [scrollbar-gutter:stable_both-edges]"
  >
    <${SectionTitle}>账号<//>
    <div class="flex items-center gap-2 rounded-md p-1.5">
      ${props.account?.faceUrl
        ? html`<img class="h-8 w-8 shrink-0 rounded-full object-cover" src=${props.account.faceUrl} alt="" />`
        : html`<span class="h-8 w-8 shrink-0 rounded-full bg-raised"></span>`}
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="truncate text-[12.5px]">${loggedIn ? (props.account?.uname ?? '已登录') : '未登录'}</span>
        <span class="truncate text-[10.5px] text-muted">
          ${loggedIn ? 'Bilibili 账号' : '登录后可搜索、同步收藏夹'}
        </span>
      </div>
      ${loggedIn
        ? html`<${TextButton}
            label="退出登录"
            icon="logout"
            onClick=${() => props.send({ type: 'auth/logout' })}
          />`
        : html`<div class="flex flex-wrap items-center gap-1">
            <${TextButton}
              label="二维码登录"
              icon="qr"
              onClick=${() => props.send({ type: 'auth/startQr' })}
            />
            <${TextButton}
              label="粘贴 Cookie"
              onClick=${() => props.send({ type: 'auth/setCookie' })}
            />
          </div>`}
    </div>

    ${props.auth ? html`<${AuthDialog} auth=${props.auth} onClose=${props.onCloseAuth} />` : null}

    <${SectionTitle}>播放<//>
    <label class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>默认音质</span>
      <select
        class="rounded-md border border-line bg-[var(--vscode-dropdown-background)] px-1.5 py-1 text-xs text-[var(--vscode-dropdown-foreground)]"
        aria-label="默认音质"
        value=${props.settingsInfo?.quality ?? 'auto'}
        onChange=${(event: Event) =>
          props.send({
            type: 'settings/setQuality',
            value: toQuality((event.currentTarget as HTMLSelectElement).value),
          })}
      >
        ${QUALITY_OPTIONS.map(
          (option) => html`<option value=${option.value}>${option.label}</option>`,
        )}
      </select>
    </label>

    <${CheckboxRow}
      label="封面取色"
      checked=${props.settingsInfo?.accentFromCover ?? true}
      onChange=${(value: boolean) => props.send({ type: 'settings/setAccent', value })}
    />
    <${CheckboxRow}
      label="状态栏播放控制"
      checked=${props.settingsInfo?.statusBarControls ?? true}
      onChange=${(value: boolean) =>
        props.send({ type: 'settings/setStatusBarControls', value })}
    />
    <${CheckboxRow}
      label="状态栏曲目信息"
      checked=${props.settingsInfo?.statusBarTrack ?? true}
      onChange=${(value: boolean) => props.send({ type: 'settings/setStatusBarTrack', value })}
    />
    <${CheckboxRow}
      label="状态栏歌词"
      checked=${props.settingsInfo?.statusBarLyrics ?? false}
      onChange=${(value: boolean) => props.send({ type: 'settings/setStatusBarLyrics', value })}
    />

    <div class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>FFmpeg</span>
      <div class="flex flex-wrap items-center justify-end gap-1">
        <span class="text-[11px] text-muted">
          ${props.settingsInfo
            ? props.settingsInfo.ffmpeg.available
              ? `可用 · ${FFMPEG_SOURCE_LABELS[props.settingsInfo.ffmpeg.source ?? 'path'] ?? '未知'}`
              : '未找到，部分音轨无法播放'
            : '点击刷新'}
        </span>
        <${IconButton}
          icon="refresh"
          title="重新检测 FFmpeg"
          onClick=${() => props.send({ type: 'settings/refresh' })}
        />
        ${props.settingsInfo && !props.settingsInfo.ffmpeg.available
          ? html`<${TextButton}
              label="配置"
              icon="settings"
              onClick=${() => props.send({ type: 'openSettings' })}
            />`
          : null}
      </div>
    </div>

    <div class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>音频缓存</span>
      <div class="flex flex-wrap items-center justify-end gap-1">
        <span class="text-[11px] text-muted">
          ${props.cacheStats
            ? `${formatBytes(props.cacheStats.sizeBytes)} / ${formatBytes(props.cacheStats.limitBytes)} · ${props.cacheStats.count} 个文件`
            : '点击刷新'}
        </span>
        <${IconButton}
          icon="refresh"
          title="刷新缓存信息"
          onClick=${() => props.send({ type: 'cache/refresh' })}
        />
        <${TextButton}
          label="清理"
          icon="trash"
          onClick=${() => props.send({ type: 'cache/clear' })}
        />
      </div>
    </div>

    <div class="flex flex-col gap-1 py-1 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span>睡眠定时</span>
        ${props.sleepTimer?.active && props.sleepTimer.endsAt !== undefined
          ? html`<${SleepTimerCountdown}
              endsAt=${props.sleepTimer.endsAt}
              onCancel=${() => props.send({ type: 'sleepTimer/cancel' })}
            />`
          : html`<div class="flex flex-wrap items-center justify-end gap-1">
              ${[15, 30, 60].map(
                (minutes) => html`<${TextButton}
                  label="${minutes} 分钟"
                  icon="sleep"
                  onClick=${() =>
                    props.send({ type: 'sleepTimer', minutes, action: 'pause' })}
                />`,
              )}
            </div>`}
      </div>
      <div class="flex items-center justify-end gap-1">
        <input
          type="number"
          min="1"
          max="180"
          step="1"
          class="w-16 rounded border border-line bg-[var(--vscode-input-background)] px-1.5 py-0.5 text-xs text-[var(--vscode-input-foreground)] outline-none focus:border-[var(--vscode-focusBorder)]"
          aria-label="自定义睡眠定时（分钟）"
          value=${customMinutes}
          onInput=${(event: Event) =>
            setCustomMinutes((event.currentTarget as HTMLInputElement).value)}
        />
        <${TextButton}
          label="设置"
          icon="check"
          onClick=${() => {
            const minutes = Number(customMinutes);
            if (Number.isFinite(minutes) && minutes > 0) {
              props.send({ type: 'sleepTimer', minutes, action: 'pause' });
            }
          }}
        />
      </div>
    </div>

    <${SectionTitle}>更多<//>
    <div class="flex flex-wrap gap-1">
      <${TextButton}
        label="导入歌单"
        icon="plus"
        onClick=${() => props.send({ type: 'importPlaylist' })}
      />
      <${TextButton}
        label="VS Code 设置"
        icon="settings"
        onClick=${() => props.send({ type: 'openSettings' })}
      />
    </div>
    <p class="my-1.5 text-[11px] leading-relaxed text-muted">
      需要 FFmpeg 的音频格式会在缺失时提示安装或配置路径。Cookie 只保存在 VS Code
      SecretStorage 中。
    </p>
  </section>`;
}
