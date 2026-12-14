# 隐私说明

## 数据收集

本扩展不收集遥测、崩溃报告或使用统计，也不上传播放内容、文件内容或凭据。

## 本地保存的数据

| 数据 | 位置 | 说明 |
| --- | --- | --- |
| Bilibili Cookie、refresh token | VS Code `SecretStorage` | 只在 Host 进程内存与系统密钥存储中 |
| 队列、收藏、历史、音量、模式 | `globalState` | 不含播放地址或凭据 |
| 音频/封面/歌词缓存 | `globalStorageUri` | 有大小上限，可清理 |

播放地址、签名参数、本地网关 token 只存在于当前会话内存，不写入磁盘。

## 网络请求

- Bilibili API（`*.bilibili.com`）：用户信息、视频信息、音轨地址、搜索、收藏夹、二维码登录。
- 音频与封面 CDN（经域名白名单校验）：只请求音频/图片。

Cookie 只发送给 Bilibili API 域名，不发送给音频 CDN，也不发送到 Webview。

## 日志

日志写入 VS Code 的 “Bilibili Music” 输出通道，并会对 URL、Cookie、Authorization 等敏感内容脱敏。

## 删除数据

- 运行 `Bilibili Music: 清除 Bilibili Cookie` 删除凭据。
- 卸载扩展会由 VS Code 清理扩展存储。
