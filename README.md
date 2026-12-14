# Bilibili Music for VS Code

在 VS Code 里播放 Bilibili 视频的音轨，不渲染视频。移植自 [AprDeci/bili-music](https://github.com/AprDeci/bili-music) 的核心音乐体验。

## 功能

- 在 VS Code 中播放 B 站视频音轨（只请求音频，不渲染视频）
- 添加 B 站链接、`b23.tv` 短链、BV 号或 AV 号
- **热门**：B 站音乐排行榜，可搜索、双击播放
- **搜索**：视频 / UP 主、联想词、搜索历史、瀑布流翻页
- **最近**：最近播放记录，可搜索、单条删除、一键清空
- **收藏**：B 站收藏夹导入、同步、新建、删除；播放器心形收藏到目标收藏夹
- **播放器**：封面、歌词、分 P 选择与搜索、进度拖动、音量 / 倍速、睡眠定时
- **队列**：拖拽排序、增删、清空、顺序 / 单曲循环 / 随机
- **状态栏**：曲目 / 歌词显示与播放控制按钮，均可在设置中开关
- 记忆播放位置，再次打开自动续播
- 多套主题配色、封面取色
- FFmpeg WASM 优先转码，系统 FFmpeg 自动兜底
- 音频磁盘缓存（LRU 限额）
- 二维码登录或手动 Cookie；Cookie 只存 VS Code SecretStorage

## 安装

从 VSIX 安装：

```bash
code --install-extension bilibili-music-vsc-0.0.81.vsix
```

或生成安装包：

```bash
pnpm install
pnpm package
```

## 使用

1. 点击 Activity Bar 的音乐图标，或运行 `Bilibili Music: 打开播放器`。
2. 用命令 `添加链接 / BV 号` 添加歌曲，或在「热门」「搜索」里双击条目直接播放。
3. 需要登录的功能（搜索、收藏夹）先运行 `二维码登录` 或 `设置 Bilibili Cookie`。
4. 播放器里可切换分 P、拖动进度、调整音量/倍速、设置睡眠定时。
5. 队列支持拖拽排序；切换文件或隐藏面板不会中断播放。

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
| `bilibiliAudio.colorTheme` | `auto` | `auto` / `sakura` / `ocean` / `forest` / `sunset` / `violet` |
| `bilibiliAudio.statusBar.showControls` | `true` | 状态栏播放控制按钮 |
| `bilibiliAudio.statusBar.showTrack` | `true` | 状态栏曲目信息 |
| `bilibiliAudio.statusBar.showLyrics` | `false` | 状态栏显示当前歌词行 |
| `bilibiliAudio.preferWasmFfmpeg` | `true` | 优先使用 FFmpeg WASM |
| `bilibiliAudio.favoriteFolderId` | `0` | 收藏目标收藏夹 ID，0 为 B 站默认收藏夹 |
| `bilibiliAudio.requestTimeoutMs` | `15000` | 接口请求超时 |
| `bilibiliAudio.enableExperimentalBilibiliApi` | `false` | 启用实验性 B 站 Web 接口 |

## FFmpeg

VS Code Webview 可靠支持 WAV / MP3 / Ogg / FLAC。B 站常见的 AAC/MP4 音轨需要转码为 MP3 才能播放。

- **优先使用 FFmpeg WASM**（`@ffmpeg/ffmpeg`，在 Webview 内运行，已随扩展打包），可在设置中关闭。
- **系统 FFmpeg 作为兜底**：WASM 不可用或失败时自动回退。安装 `ffmpeg` 到 PATH，或配置 `bilibiliAudio.ffmpegPath`。
- 设置页会显示 FFmpeg 检测状态。
- 由于内置 WASM 核心，VSIX 体积约 10MB。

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
- **进度跳转暂时不可用/不稳定**：部分音源或转码流无法拖动进度条，界面在检测到不可 seek 时会自动禁用滑块。

## 开发

```bash
pnpm install
pnpm build          # esbuild + Tailwind CSS
pnpm test           # Vitest
pnpm typecheck
pnpm lint
pnpm test:extension # @vscode/test-electron
```

架构与约定见 `AGENTS.md`，设计见 `设计说明书.md`，进度见 `checklist.txt`。

## 许可

MIT。音频内容版权归原权利人所有；本扩展只是本地播放控制器。
