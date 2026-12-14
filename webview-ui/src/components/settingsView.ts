import { html } from '../i18nHtml';
import type {
  AccountView,
  AudioQualityView,
  AuthQrView,
  PlayerCommand,
  SettingsStateView,
} from '../../../shared/protocol';
import { formatBytes } from '../../../shared/bytes';
import { LOCALE_IDS, LOCALE_LABELS } from '../../../shared/i18n';
import { t } from '../i18n';
import { COLOR_THEMES } from '../store/colorThemes';
import { AuthDialog } from './authDialog';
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

const THEME_DOT: Readonly<Record<string, string>> = {
  auto: 'bg-[var(--vscode-focusBorder)]',
  sakura: 'bg-[#FB7299]',
  ocean: 'bg-[#4EA6EA]',
  forest: 'bg-[#57B36A]',
  sunset: 'bg-[#F08A4B]',
  violet: 'bg-[#A57BE8]',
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

export function SettingsView(props: {
  account: AccountView | null;
  auth: AuthQrView | null;
  cacheStats: { sizeBytes: number; limitBytes: number; count: number } | null;
  settingsInfo: SettingsStateView | null;
  send: (command: PlayerCommand) => void;
  onCloseAuth: () => void;
}) {
  const loggedIn = props.account?.isLogin === true;
  return html`<section
    class="bm-settings flex flex-1 flex-col overflow-y-auto p-3.5 [scrollbar-gutter:stable_both-edges]"
  >
    <${SectionTitle}>${t('账号')}<//>
    <div class="flex items-center gap-2 rounded-md p-1.5">
      ${props.account?.faceUrl
        ? html`<img class="h-8 w-8 shrink-0 rounded-full object-cover" src=${props.account.faceUrl} alt="" />`
        : html`<span class="h-8 w-8 shrink-0 rounded-full bg-raised"></span>`}
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="truncate text-[12.5px]">${loggedIn ? (props.account?.uname ?? '已登录') : '未登录'}</span>
        <span class="truncate text-[10.5px] text-muted">
          ${loggedIn ? 'Bilibili 账号' : t('登录后可搜索、同步收藏夹')}
        </span>
      </div>
      ${loggedIn
        ? html`<${TextButton}
            label=${t('退出登录')}
            icon="logout"
            onClick=${() => props.send({ type: 'auth/logout' })}
          />`
        : html`<div class="flex flex-wrap items-center gap-1">
            <${TextButton}
              label=${t('二维码登录')}
              icon="qr"
              onClick=${() => props.send({ type: 'auth/startQr' })}
            />
            <${TextButton}
              label=${t('粘贴 Cookie')}
              onClick=${() => props.send({ type: 'auth/setCookie' })}
            />
          </div>`}
    </div>

    ${props.auth ? html`<${AuthDialog} auth=${props.auth} onClose=${props.onCloseAuth} />` : null}

    <${SectionTitle}>${t('播放')}<//>
    <label class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>${t('默认音质')}</span>
      <select
        class="rounded-md border border-line bg-[var(--vscode-dropdown-background)] px-1.5 py-1 text-xs text-[var(--vscode-dropdown-foreground)]"
        aria-label=${t('默认音质')}
        value=${props.settingsInfo?.quality ?? 'auto'}
        onChange=${(event: Event) =>
          props.send({
            type: 'settings/setQuality',
            value: toQuality((event.currentTarget as HTMLSelectElement).value),
          })}
      >
        ${QUALITY_OPTIONS.map(
          (option) => html`<option value=${option.value}>${t(option.label)}</option>`,
        )}
      </select>
    </label>

    <${CheckboxRow}
      label=${t('封面取色')}
      checked=${props.settingsInfo?.accentFromCover ?? true}
      onChange=${(value: boolean) => props.send({ type: 'settings/setAccent', value })}
    />
    <div class="flex flex-col gap-1 py-1 text-xs">
      <span>主题配色</span>
      <div class="flex flex-wrap gap-1">
        ${COLOR_THEMES.map((theme) => {
          const active = (props.settingsInfo?.colorTheme ?? 'auto') === theme.id;
          return html`<button
            type="button"
            title=${t(theme.label)}
            aria-pressed=${active}
            class=${`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors ${active ? 'border-accent text-accent' : 'border-line text-muted hover:bg-hover'}`}
            onClick=${() => props.send({ type: 'settings/setTheme', value: theme.id })}
          >
            <span
              class=${`h-2.5 w-2.5 rounded-full ${THEME_DOT[theme.id] ?? ''}`}
            ></span>
            ${t(theme.label)}
          </button>`;
        })}
      </div>
    </div>
    <${CheckboxRow}
      label=${t('状态栏播放控制')}
      checked=${props.settingsInfo?.statusBarControls ?? true}
      onChange=${(value: boolean) =>
        props.send({ type: 'settings/setStatusBarControls', value })}
    />
    <${CheckboxRow}
      label=${t('状态栏曲目信息')}
      checked=${props.settingsInfo?.statusBarTrack ?? true}
      onChange=${(value: boolean) => props.send({ type: 'settings/setStatusBarTrack', value })}
    />
    <${CheckboxRow}
      label=${t('状态栏歌词')}
      checked=${props.settingsInfo?.statusBarLyrics ?? false}
      onChange=${(value: boolean) => props.send({ type: 'settings/setStatusBarLyrics', value })}
    />

    <${CheckboxRow}
      label=${t('优先使用 FFmpeg WASM')}
      checked=${props.settingsInfo?.preferWasmFfmpeg ?? true}
      onChange=${(value: boolean) => props.send({ type: 'settings/setWasmFfmpeg', value })}
    />

    <div class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>${t('默认收藏夹目标')}</span>
      <div class="flex items-center gap-1">
        <span class="text-[11px] text-muted">
          ${props.settingsInfo?.favoriteFolderId
            ? `#${props.settingsInfo.favoriteFolderId}`
            : t('B 站默认收藏夹')}
        </span>
        <${TextButton}
          label=${t('选择')}
          icon="heart"
          onClick=${() => props.send({ type: 'favorite/selectTarget' })}
        />
      </div>
    </div>

    <div class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>${t('FFmpeg 二进制')}</span>
      <div class="flex flex-wrap items-center justify-end gap-1">
        <span class="text-[11px] text-muted">
          ${props.settingsInfo
            ? props.settingsInfo.ffmpeg.available
              ? `${t('可用')} · ${FFMPEG_SOURCE_LABELS[props.settingsInfo.ffmpeg.source ?? 'path'] ?? '未知'}`
              : t('未找到，部分音轨无法播放')
            : t('点击刷新')}
        </span>
        <${IconButton}
          icon="refresh"
          title="重新检测 FFmpeg"
          onClick=${() => props.send({ type: 'settings/refresh' })}
        />
        ${props.settingsInfo && !props.settingsInfo.ffmpeg.available
          ? html`<${TextButton}
              label=${t('配置')}
              icon="settings"
              onClick=${() => props.send({ type: 'openSettings' })}
            />`
          : null}
      </div>
    </div>

    <div class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>${t('音频缓存')}</span>
      <div class="flex flex-wrap items-center justify-end gap-1">
        <span class="text-[11px] text-muted">
          ${props.cacheStats
            ? `${formatBytes(props.cacheStats.sizeBytes)} / ${formatBytes(props.cacheStats.limitBytes)} · ${props.cacheStats.count} 个文件`
            : t('点击刷新')}
        </span>
        <${IconButton}
          icon="refresh"
          title="刷新缓存信息"
          onClick=${() => props.send({ type: 'cache/refresh' })}
        />
        <${TextButton}
          label=${t('清理')}
          icon="trash"
          onClick=${() => props.send({ type: 'cache/clear' })}
        />
      </div>
    </div>

    <${SectionTitle}>${t('更多')}<//>
    <label class="flex items-center justify-between gap-2 py-1 text-xs">
      <span>${t('界面语言')}</span>
      <select
        class="rounded-md border border-line bg-[var(--vscode-dropdown-background)] px-1.5 py-1 text-xs text-[var(--vscode-dropdown-foreground)]"
        aria-label=${t('界面语言')}
        value=${props.settingsInfo?.localeSetting ?? 'auto'}
        onChange=${(event: Event) =>
          props.send({
            type: 'settings/setLocale',
            value: (event.currentTarget as HTMLSelectElement)
              .value as (typeof LOCALE_IDS)[number],
          })}
      >
        ${LOCALE_IDS.map(
          (id) => html`<option value=${id}>
            ${id === 'auto' ? t('自动') : LOCALE_LABELS[id]}
          </option>`,
        )}
      </select>
    </label>
    <div class="flex flex-wrap gap-1">
      <${TextButton}
        label=${t('导入歌单')}
        icon="plus"
        onClick=${() => props.send({ type: 'importPlaylist' })}
      />
      <${TextButton}
        label=${t('VS Code 设置')}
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
