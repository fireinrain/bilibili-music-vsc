# AGENTS.md

本文件是 AI 编码代理与开发者在本仓库中的强制工作约定。

本仓库是 [AprDeci/bili-music](https://github.com/AprDeci/bili-music)（Flutter 桌面/移动 B 站音乐客户端）的 **VS Code 扩展移植版**。原项目只作为功能与行为参考；本仓库的实现语言、架构与 UI 全部重新设计。

配套文档：

- `checklist.txt`：按阶段拆分的实现步骤，完成一项勾选一项，不跳过前置阶段。
- 原项目只读参考：需要时把 `https://github.com/AprDeci/bili-music` 克隆到临时目录查看源码，不作为本仓库依赖，也不复制其架构或依赖。

若任务要求与本文档冲突，先停止实现，指出冲突并给出符合边界的替代方案，不得静默改变产品边界。

---

## 1. 项目定位与范围

### 1.1 定位

在 VS Code 内播放用户有权访问的 Bilibili 视频音轨，并提供接近原项目的音乐体验：播放器、队列、搜索、收藏夹、歌单导入、元信息/歌词匹配、动态取色、历史记录。

### 1.2 移植范围基线

**P0（首个可用版本）**

- 添加 B 站视频 URL / `b23.tv` 短链 / BV 号 / AV 号，解析元数据与分 P。
- 仅解析 `dash.audio`（含 FLAC 音轨候选），按音质偏好选择。
- 播放/暂停/上一首/下一首/进度/音量/静音/倍速。
- 队列：添加、删除、重排、清空、指定播放；顺序/单曲循环/随机。
- 播放器 Webview：封面、标题、进度、控制、队列、歌词面板。
- 状态栏、命令面板、Activity Bar 视图、编辑器标题按钮。
- 持久化：队列、音量、模式、历史、收藏；重启恢复但不自动播放。
- 登录：手动 Cookie 或二维码扫码（Passport QR）。
- 最近播放、收藏（本地歌单）、睡眠定时器。
- 严格 CSP、loopback 音频网关、Cookie 只存 `SecretStorage`。

**P1**

- 搜索（视频/用户、联想词、历史、排序、分页）。
- B 站收藏夹同步（文件夹列表、内容分页、增删）。
- 本地歌单导入（JSON / M3U / TXT）+ B 站搜索匹配。
- 元信息匹配：关键词提取、B 站字幕歌词、手动修正。
- 首页音乐排行榜。
- 歌词：B 站字幕、手动偏移。
- 音频磁盘缓存（有限额 LRU，仅个人使用，不提供分享/分发）。
- 封面动态取色（跟随 VS Code 主题）。

**P2 / 平台受限**

- WebDAV 歌单同步、章节、字幕文档、在线观看人数。
- 评论：暂不移植（编辑器场景价值低；如做，需单独设计且默认关闭）。
- 车机 UI、桌面歌词浮窗、系统托盘、迷你播放器：用 VS Code 状态栏/编辑器标题/命令替代。
- 系统媒体键、Media Session：以 VS Code 与操作系统实际能力为准，不承诺。
- 自动更新：交给 VS Code Marketplace。
- Remote SSH / WSL / Codespaces：首版明确不支持；不得为远程可达而监听公网。

### 1.3 不可违反的边界

- 只请求、处理和播放音频轨道；不渲染视频，不请求视频轨道作为默认行为。
- 不绕过登录、会员、付费、地区、版权、DRM、验证码或风控；403/429 时停止并说明。
- 不伪造设备身份、不做代理池或身份轮换。
- 不自动读取浏览器 Cookie/Profile/钥匙串；Cookie 只由用户主动提供。
- Cookie、签名 URL、临时 token、完整请求头不得进入 Webview、普通存储、日志、测试快照或错误消息。
- 不把 B 站非官方 Web 接口描述为“官方”“稳定”或“受支持 API”。
- 本地缓存只用于用户自己的播放体验；不提供内容分享、导出或批量抓取。

---

## 2. 技术基线

| 项             | 约定                                                                  |
| -------------- | --------------------------------------------------------------------- |
| 语言           | TypeScript，`strict: true`，`noUncheckedIndexedAccess: true`           |
| Extension Host | VS Code Extension API + Node.js（VS Code 自带运行时）                 |
| Webview UI     | **Preact + htm**（无 JSX），自定义 CSS + VS Code 主题变量              |
| UI 组件        | 无第三方组件库；自研小组件 + 内联 SVG 图标（Lucide 子集，MIT）          |
| 状态管理       | Webview：单一 store + reducer；Extension Host：服务对象 + 事件         |
| 音频           | Webview `HTMLAudioElement` + Extension Host loopback 音频网关          |
| 转码（可选）   | 系统 FFmpeg（用户自备，不捆绑）                                        |
| 构建           | esbuild：Extension Host → CJS，Webview → IIFE                         |
| 包管理         | pnpm，提交 `pnpm-lock.yaml`                                            |
| 单元测试       | Vitest（Node 与 jsdom 环境）                                           |
| 扩展集成测试   | `@vscode/test-electron` + Mocha                                        |
| 打包           | `vsce`                                                                |

### 2.1 为什么选 Preact + htm

- 运行时约 4KB gzip，启动与渲染快，满足“轻量、速度快”。
- 组件模型足够支撑播放器、队列、搜索、收藏、设置等多个视图。
- htm 使用模板字符串，不需要 JSX 编译器，esbuild 配置最简单。
- 不引入重型组件库；所有样式直接使用 VS Code CSS 变量，天然适配深色/浅色/高对比度主题。
- 备选方案：React（体积大）、Vue（运行时与编译器重）、Svelte（额外编译链）、Lit（组件模型偏底层）、原生 DOM（多视图状态同步成本高）。

### 2.2 体积预算

| 产物                    | 预算（minify 后）        |
| ----------------------- | ----------------------- |
| `dist/webview/main.js`  | ≤ 136KB / ≤ 40KB gzip    |
| `dist/webview/main.css` | ≤ 36KB / ≤ 8KB gzip      |
| `dist/extension.js`     | ≤ 224KB（不含 `vscode`） |

超过预算先分析依赖；不允许引入大型 UI、图标、日期或状态库。

### 2.3 依赖原则

1. Extension Host 优先 Node 内置模块：`fetch`、`http`、`crypto`、`child_process`、`stream`。
2. Webview 运行时依赖只允许 Preact 与 htm。
3. 新增依赖前说明：解决什么问题、为何平台 API 不够、许可证、体积、维护状态。
4. 不引入用于 Cookie 提取、反验证码、代理轮换、指纹伪造或内容抓取的依赖。

---

## 3. 架构边界

```text
webview-ui (Preact + htm)
   │ typed message bridge
   ▼
src/webview (panel, router, csp, protocol)
   │
   ▼
src/application (playerController, playbackOrchestrator, queueService,
                 favoritesService, searchService, playlistImport, sleepTimer,
                 lyricsService, partNavigator, suggestScheduler)
   ├── src/domain (models, errors, state machine, queue, library)
   ├── src/storage (playerStateRepository, secretRepository, resumePositionStore,
                    schema, validation, migrations)
   ├── src/providers (MediaProvider → Bilibili)
   └── src/playback (audioGateway, audioSession, upstream fetcher, ffmpeg)
```

### 3.1 模块职责

- `src/domain/`：纯类型、错误、状态转移、纯函数；禁止导入 `vscode`、Node、网络库或 Preact。
- `src/application/`：用例编排；依赖接口，不依赖 B 站 JSON。
- `src/providers/bilibili/`：所有 B 站 API URL、参数、wbi 签名、响应 Schema 与映射。
- `src/playback/`：音频源获取、本地网关、FFmpeg、session 生命周期。
- `src/storage/`：普通状态与密钥存储；普通存储禁止保存凭据或播放源地址。
- `src/webview/`：Webview 创建、CSP、消息路由、销毁生命周期。
- `webview-ui/`：界面组件；不得直接访问 B 站 API、读取 Cookie 或建立任意上游连接。
- `src/commands/`：命令注册；只调用 application 服务。
- `src/configuration/`：设置项、命令 ID、常量的集中定义。

### 3.2 禁止的跨层捷径

- UI 直接调用 B 站 API 或拼接 CDN URL。
- Provider 操作 DOM、Webview 或队列 UI。
- Domain 导入 `vscode`、`child_process`、HTTP 客户端或 Preact。
- 把所有逻辑塞进 `extension.ts`。
- 多个文件重复定义同一 API 端点或响应映射。
- 不得把任何第三方元数据服务设为播放核心路径。

---

## 4. TypeScript 与代码规范

- 公共函数、服务接口、跨模块数据结构必须有明确类型。
- 禁止无解释的 `any`；外部 JSON 用 `unknown` + 运行时校验。
- 禁止用 `as` 把未校验的 HTTP 响应伪装成内部模型。
- 避免非空断言 `!`；确需时注释不变量。
- 异步函数必须处理错误与取消；网络操作支持 `AbortSignal`。
- 不写空 `catch`；转成领域错误时保留安全的 cause。
- 使用 `const`；避免可变共享单例。
- 优先组合而非巨大服务类；不为“预留扩展性”创建无调用方的抽象。
- 所有用户可见字符串集中定义；错误文案不得暴露内部秘密。

### 4.1 命名

- 类型/类/组件：`PascalCase`。
- 变量/函数/方法：`camelCase`。
- 常量：语义化 `UPPER_SNAKE_CASE` 或 `camelCase`，文件内保持一致。
- 文件名：`camelCase`，例如 `audioGateway.ts`、`bilibiliWbiSigner.ts`、`audioGateway.test.ts`。
- 命令 ID 与设置键统一以 `bilibiliAudio.` 开头。
- Provider 内 B 站字段名保持原文，归一化模型使用业务命名。

---

## 5. Bilibili Provider 规则

### 5.1 接口性质

B 站 Web 接口是社区整理的非官方、易变接口。端点只能存在于 Provider 层，并有独立 runtime schema 与 mapper。必须标注来源与非官方性质。

原项目已验证使用的端点（仅作适配参考）：

| 用途         | 端点                                                        |
| ------------ | ----------------------------------------------------------- |
| 用户/导航    | `/x/web-interface/nav`                                      |
| 视频信息     | `/x/web-interface/view`                                     |
| 播放地址     | `/x/player/wbi/playurl`（`fnval=4048&fnver=0&qn=80&fourk=1`） |
| 播放器附加   | `/x/player/v2`、`/x/player/wbi/v2`                          |
| 搜索         | `/x/web-interface/wbi/search/type`                           |
| 搜索联想     | `https://s.search.bilibili.com/main/suggest`                 |
| 音乐排行榜   | `/x/web-interface/ranking/v2`                               |
| 收藏夹列表   | `/x/v3/fav/folder/created/list-all`                          |
| 收藏夹内容   | `/x/v3/fav/resource/list`、`/x/v3/fav/resource/ids`          |
| 收藏夹操作   | `/x/v3/fav/folder/add|edit|del`、`/x/v3/fav/resource/deal`、`/x/v3/fav/resource/batch-del` |
| 历史         | `/x/web-interface/history/cursor`                           |
| UP 主        | `/x/web-interface/card`、`/x/space/wbi/arc/search`           |
| 合集         | `/x/polymer/web-space/seasons_series_list`、`.../seasons_archives_list` |
| 二维码登录   | `https://passport.bilibili.com/x/passport-login/web/qrcode/generate|poll` |
| 退出登录     | `https://passport.bilibili.com/login/exit/v2`                |

### 5.2 wbi 签名

- 从 `nav` 响应读取 `wbi_img.img_url` / `sub_url`，提取文件名作为 `imgKey` / `subKey`。
- `mixinKey`：用原项目的 64 位置换表对 `imgKey + subKey` 取前 32 位。
- 参数按 key 排序，值去除 `!'()*`，URL 编码；追加 `wts`（秒级时间戳）。
- `w_rid = md5(query + mixinKey)`。
- 密钥短期缓存；签名函数必须是纯函数并有固定向量测试。

### 5.3 输入与请求

- 只接受 `b23.tv`、`www.bilibili.com/video/...`、`m.bilibili.com`、BV 号、AV 号；仅 HTTPS。
- 短链接展开最多 3 跳，逐跳校验 host 与 scheme。
- 不允许用户提供任意 host、协议、文件 URL、`localhost`、私网 IP 或 metadata 地址。
- 禁止把未校验输入拼进 URL、Header 或 shell 命令。
- 设置超时、取消与有限重试；尊重 `Retry-After`；不无限重试、不换身份。
- 元数据短期缓存；播放 URL 只存内存，不持久化；过期最多重新解析一次。
- 只使用 `dash.audio`（及 `dash.flac.audio`），绝不误选 `dash.video`。
- 按带宽排序，依据音质偏好（auto / hi-res / 192K / 132K）选择；不可用时合理回退。

### 5.4 会话与 Cookie

- 登录态包括 `SESSDATA`、`bili_jct`、`DedeUserID`、`refresh_token`、mid、uname、face、wbi keys、buvid3。
- Cookie 与 refresh token 只存 `SecretStorage`；非敏感展示信息（mid、uname、face 缓存）可存 `globalState`。
- 二维码登录：Extension Host 请求二维码 URL + key，生成 QR SVG 发给 Webview；轮询成功后从 `Set-Cookie` 提取凭据。
- 退出登录：调用 Passport 退出接口（带 CSRF），无论远端结果如何都清除本地凭据。
- Cookie 只附加到白名单内的 B 站 API 域名，不转发给音频 CDN。
- 测试只用虚构/脱敏 Cookie。

---

## 6. 音频、网关与 FFmpeg

### 6.1 播放格式

- 不假设所有 B 站音轨都能被 Webview 原生播放（原项目使用 media_kit/libmpv，可播全部格式）。
- 原生路径：格式/编码确认兼容时，经本地网关直接传递。
- 转码路径（可选）：FFmpeg 输出 MP3；必须带 `-vn`，不把视频流交给 FFmpeg。
- 不捆绑 FFmpeg；检测系统 `ffmpeg`，允许配置 `bilibiliAudio.ffmpegPath`。
- 缺少 FFmpeg 时给出安装与配置提示，不静默失败。

### 6.2 子进程

- 使用 `spawn(executable, args, { shell: false, stdio: [...] })`；禁止 `exec`/`execSync` 拼接命令。
- Cookie、授权 Header、秘密不得出现在 argv；上游请求由 Extension Host 发起，经 stdin 管道交给 FFmpeg。
- stdout 为音频流；stderr 限长缓冲并过滤 URL/凭据。
- 每个 AudioSession 只拥有自己创建的进程和流；dispose 幂等。
- 切歌、停止、清空队列、切换音源、deactivate 时终止旧进程。
- 不新增内容分享/导出能力；缓存文件只在扩展存储目录内。

### 6.3 本地 Audio Gateway

- 只绑定 `127.0.0.1`；禁止 `0.0.0.0`、`::` 或外网监听。
- 端口由系统分配；session token 使用 CSPRNG（≥256 bit）。
- token 只在当前 session 内存中；不写设置、存储、日志。
- 每个请求校验 token、Host、路径、方法和 session 归属。
- Webview 只访问本地 gateway URL；不能提交任意上游 URL。
- 上游域名使用 allowlist（`bilivideo.com`、`bilivideo.cn`、`hdslb.com` 等）；重定向逐跳复验；解析后校验 IP，拒绝 loopback、link-local、私网、CGNAT、metadata 地址。
- 限制并发 session、连接/空闲超时和缓冲上限。
- 清理 session 时 abort 上游、kill FFmpeg、结束响应流。
- 返回最少必要 Header；封面端点才允许受控 CORS（用于 Canvas 取色），不使用通配符。
- 不是通用代理服务器；Remote Host 未适配时明确提示不支持。

---

## 7. Webview 与消息通信

- 消息使用带 `type` 的 discriminated union，带 `schemaVersion`。
- 每条消息进入业务逻辑前做 runtime 校验；未知 type 不抛未捕获异常。
- 消息只携带非敏感元数据、trackId、控制命令、播放进度。
- 禁止携带 Cookie、播放源 URL、签名参数、FFmpeg 路径或 gateway token。
- Extension Host 是状态权威；Webview 只发送用户意图、上报音频元素事件。
- Webview 初始化请求一次完整快照；重连可重复请求，不重复创建音频 session。
- 用户内容一律按纯文本渲染，不使用未净化的 `innerHTML`。

### 7.1 CSP

- `default-src 'none'`；脚本使用 nonce；禁止 `unsafe-eval`。
- 不加载远程脚本、字体或样式。
- `media-src` 只允许本地 Audio Gateway；封面经受控代理。
- `img-src` 允许 gateway 与 `data:`（二维码）。
- 深色、浅色、高对比度主题都要可用；按钮有 Tooltip、ARIA 标签与键盘焦点样式。

---

## 8. 状态与持久化

- Extension Host 拥有队列、播放状态、音量、模式、倍速等真实状态。
- Webview store 只是投影，不是持久化权威。
- 普通数据存 `globalState` 或 `globalStorageUri`；密钥只存 `SecretStorage`。
- 不持久化临时 CDN 地址、签名参数、gateway token 或音频 session。
- 持久化结构含 `schemaVersion`，读取时运行时校验；迁移失败备份旧数据并恢复默认值。
- 历史记录有上限；恢复队列不等于自动播放。
- 音频缓存有上限（LRU），索引可重建；缓存文件不得被当作可分享的下载内容。
- 导入歌单 JSON 时拒绝 `cookie`、`sessdata`、`url`、`sourceUrl`、`token` 等敏感字段。

---

## 9. VS Code API 使用

- 所有 Disposable 进入 `context.subscriptions` 或明确的生命周期对象。
- `activate()` 只创建依赖、注册命令/视图，不联网。
- `deactivate()` 停止播放、关闭网关、终止 FFmpeg、取消请求、释放 Webview。
- `onDidDispose` 清理对应面板资源。
- 命令处理器只调用应用服务。
- 状态栏简短，Tooltip 提供完整标题与控制说明。
- 避免不必要的全局激活事件。
- 快捷键通过 `contributes.keybindings` 提供，默认不与 VS Code 常用快捷键冲突。

---

## 10. 日志与错误

- 统一 Logger/OutputChannel，禁止散落 `console.log`。
- 日志默认脱敏；新增字段必须检查是否含 Cookie、token、签名 query、CDN URL 或用户原文。
- 用户看到领域错误码映射后的可读信息，不展示原始响应 body。
- HTTP 错误只记录状态码、Provider ID、耗时；除非确认安全不记录 URL。
- FFmpeg stderr 过滤 URL 与请求头。
- 诊断命令只输出环境、FFmpeg 可用性、扩展版本、VS Code 版本、Provider 状态和脱敏错误摘要。
- 不添加默认遥测。

---

## 11. 测试要求

每个功能变更都要有对应测试；“手动试过”不能替代关键单元测试。

最低覆盖：

- URL 解析：合法、非法、短链接、重定向、恶意域名、边界输入。
- wbi 签名：固定输入与期望输出。
- Provider mapper：fixture 映射、字段缺失、未知字段、错误码、空音轨、FLAC 候选。
- 音质选择：auto/hires/192K/132K 与回退。
- Queue：全部变更、顺序、单曲循环、随机、边界。
- State Machine：合法/非法转移、并发事件、旧 session 迟到事件。
- Storage：损坏数据、迁移、历史上限、敏感字段过滤。
- FFmpeg：不存在、无权限、启动失败、提前退出、stdin/stdout 错误。
- Gateway：loopback bind、token、Host、allowlist、redirect、SSRF、Range、背压、dispose。
- 歌单导入匹配：时长容差、分区黑名单/优先级、敏感字段拒绝。
- 元信息关键词提取：各种标题格式。
- Message Bridge：schema、未知 type、恶意字段、版本不匹配。
- Webview：store reducer 与关键组件渲染。
- Extension Integration：命令注册、视图启动、Webview 恢复、deactivate 清理。

测试数据必须人工构造或脱敏；不提交真实 Cookie、用户 ID、私有视频信息或完整签名 URL；CI 不反复调用线上 B 站接口。

提交前至少运行（脚本名以 `package.json` 为准）：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:extension
pnpm package
```

不得声称运行了未执行的测试。

---

## 12. Git 与变更管理

- 一次变更聚焦一个功能或缺陷。
- 每次交付变更时：递增 `package.json` 版本号、更新 `CHANGELOG.md`、重新打包 VSIX，并删除旧版本的 `.vsix`。
- 不无故格式化整个仓库，不覆盖用户已有改动。
- 不提交 `.env`、Cookie、令牌、日志、缓存音频或本机绝对路径。
- 新增设置、命令 ID、错误码或持久化 schema 时同步更新文档与测试。
- Provider 行为变化时同步更新脱敏 fixture 与接口说明。
- 不修改 lockfile 中无关依赖。
- Commit message 使用 Conventional Commits：`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`。

---

## 13. Agent 工作流程

1. 阅读本文件与 `checklist.txt` 当前阶段。
2. 检查仓库实际结构、`package.json`、锁文件和未提交改动。
3. 如需参考原项目行为，只读取临时目录中的源码，不复制其架构或依赖。
4. 将需求拆成最小可验收步骤；合规、安全、架构改动先列风险。
5. 在正确模块实现，不跨层打补丁。
6. 先类型与错误模型，再业务逻辑，最后 UI。
7. 覆盖正常、异常、取消、资源释放路径的测试。
8. 运行 lint、typecheck、单元测试、扩展测试与打包。
9. 检查 diff：凭据泄露、日志 URL、任意网络请求、子进程注入、Disposable 释放。
10. 更新文档与配置示例。
11. 最终报告：改动概要、文件清单、测试命令与结果、未完成项、已知限制。

### 13.1 Agent 不得做的事

- 不得因测试不便而删除测试或降低断言。
- 不得用 `@ts-ignore`、`as any` 或关闭 lint 规则掩盖类型问题（除非有明确注释与理由）。
- 不得在未告知用户的情况下替换技术栈或重写项目结构。
- 不得自动执行需要用户账号登录的操作。
- 不得把用户提供的 Cookie 复制进代码、命令、测试或文档。
- 不得宣称扩展兼容某平台，除非实际测试过。
- 不得把社区接口文档称为官方 API 文档。
- 不得为了“让它能播”而绕过 403、429、验证码、会员或地区限制。

---

## 14. Definition of Done

- 与本文档的范围和边界一致。
- 代码位于正确层，无不合理跨层依赖。
- strict 类型检查、lint、相关测试通过。
- 错误、取消、清理路径有覆盖。
- 无敏感信息进入普通存储、Webview、日志、fixture 或 argv。
- 新增配置、命令、错误码、架构决策有文档。
- 不做空壳按钮或假功能；无法完成的行为明确说明。
- 最终答复准确列出完成内容、测试结果与剩余风险。
