# Bilibili Music for VS Code

在 VS Code 里播放 Bilibili 视频的音轨，不渲染视频。移植自 [AprDeci/bili-music](https://github.com/AprDeci/bili-music) 的核心音乐体验。

## 功能

- 粘贴 B 站视频链接、`b23.tv` 短链、BV 号或 av 号加入队列
- 仅请求音频轨道（DASH audio / FLAC），按音质偏好选择
- 播放器前台：封面、标题、进度、播放控制、音量、倍速、歌词、队列
- 队列：添加、删除、重排、清空、跳转；顺序 / 单曲循环 / 随机
- 状态栏、命令面板、Activity Bar 播放器视图、编辑器标题按钮
- 二维码登录或手动 Cookie；Cookie 只存 VS Code SecretStorage
- 搜索视频 / UP 主、联想词、历史
- B 站收藏夹同步、外部歌单导入（JSON / M3U / TXT）
- 收藏、播放历史、睡眠定时、封面动态取色（可选）
- 本地缓存（LRU 限额）与 FFmpeg 转码播放

## 安装

从 VSIX 安装：

```bash
code --install-extension bilibili-music-vsc-0.0.61.vsix
```

或生成安装包：

```bash
pnpm install
pnpm package
```

## 使用

1. 点击 Activity Bar 的音乐图标，或运行 `Bilibili Music: 打开播放器`。
2. 在播放器底部粘贴 B 站链接 / BV 号，点击添加。
3. 需要登录的功能（搜索、收藏夹同步）先运行 `二维码登录` 或 `设置 Bilibili Cookie`。
4. 点击播放；切换文件或隐藏面板不会中断播放。

## 设置

| 设置 | 默认 | 说明 |
| --- | --- | --- |
| `bilibiliAudio.defaultQuality` | `auto` | `auto` / `hires` / `k192` / `k132` |
| `bilibiliAudio.ffmpegPath` | `""` | FFmpeg 路径，空表示搜索 PATH |
| `bilibiliAudio.volume` | `0.7` | 初始音量 |
| `bilibiliAudio.repeatMode` | `sequence` | `sequence` / `singleRepeat` / `shuffle` |
| `bilibiliAudio.keepPlayingWhenHidden` | `true` | 面板隐藏时继续播放 |
| `bilibiliAudio.autoPlayAfterAdd` | `false` | 添加后自动播放 |
| `bilibiliAudio.maxHistoryItems` | `200` | 历史上限 |
| `bilibiliAudio.accentFromCover` | `true` | 封面取色 |
| `bilibiliAudio.cacheLimitMb` | `512` | 缓存上限 |
| `bilibiliAudio.lyricOffsetMs` | `0` | 歌词偏移 |

## FFmpeg

VS Code Webview 可靠支持 WAV / MP3 / Ogg / FLAC。B 站常见的 AAC/MP4 音轨需要 FFmpeg 转码为 MP3 才能播放；FLAC 可以原生播放。

1. 安装 FFmpeg（确保 `ffmpeg` 在 PATH 中），或
2. 配置 `bilibiliAudio.ffmpegPath`。

扩展不会捆绑 FFmpeg 二进制。未安装时播放会提示 `FFMPEG_NOT_FOUND`，设置页会显示检测状态。

## 隐私与凭据

- 不收集遥测。
- Cookie 只保存在 VS Code `SecretStorage`，不进入 Webview、日志或普通存储。
- 播放缓存保存在扩展的 `globalStorageUri`，可在设置中限制大小。
- 所有网络请求只发往 Bilibili 域名与经白名单校验的音频 CDN。

详见 `PRIVACY.md`。

## 限制

- B 站 Web 接口为非官方、易变接口；接口变化可能导致功能失效。
- 不绕过登录、会员、付费、地区、版权、DRM、验证码或风控。
- 首版仅支持 VS Code 桌面本地 Extension Host；Remote SSH / WSL / Codespaces 暂不支持。
- 播放器面板隐藏时的行为取决于 Webview 生命周期设置。

## 开发

```bash
pnpm install
pnpm build          # esbuild
pnpm test           # Vitest
pnpm typecheck
pnpm lint
pnpm test:extension # @vscode/test-electron
```

架构与约定见 `AGENTS.md`，设计见 `设计说明书.md`，进度见 `checklist.txt`。

## 许可

MIT。音频内容版权归原权利人所有；本扩展只是本地播放控制器。
