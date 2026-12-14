export const LOCALE_IDS = ['auto', 'zh-CN', 'zh-TW', 'en', 'ja'] as const;

export type LocaleId = (typeof LOCALE_IDS)[number];
export type ResolvedLocale = Exclude<LocaleId, 'auto'>;

export const LOCALE_LABELS: Readonly<Record<LocaleId, string>> = {
  auto: '自动',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  ja: '日本語',
};

export function resolveLocale(setting: LocaleId, vscodeLanguage: string): ResolvedLocale {
  if (setting !== 'auto') {
    return setting;
  }
  const language = vscodeLanguage.toLowerCase();
  if (language.startsWith('zh-tw') || language.startsWith('zh-hk') || language.includes('hant')) {
    return 'zh-TW';
  }
  if (language.startsWith('zh')) {
    return 'zh-CN';
  }
  if (language.startsWith('ja')) {
    return 'ja';
  }
  if (language.startsWith('en')) {
    return 'en';
  }
  return 'zh-CN';
}

interface Translation {
  'zh-TW': string;
  en: string;
  ja: string;
}

/**
 * Keyed by the Simplified Chinese source string, so a missing entry falls back
 * to the original text instead of a broken placeholder.
 */
const CATALOG: Readonly<Record<string, Translation>> = {
  播放: { 'zh-TW': '播放', en: 'Play', ja: '再生' },
  热门: { 'zh-TW': '熱門', en: 'Popular', ja: '人気' },
  搜索: { 'zh-TW': '搜尋', en: 'Search', ja: '検索' },
  最近: { 'zh-TW': '最近', en: 'Recent', ja: '最近' },
  收藏: { 'zh-TW': '收藏', en: 'Favorites', ja: 'お気に入り' },
  设置: { 'zh-TW': '設定', en: 'Settings', ja: '設定' },

  未在播放: { 'zh-TW': '未在播放', en: 'Nothing playing', ja: '再生していません' },
  正在播放: { 'zh-TW': '正在播放', en: 'Playing', ja: '再生中' },
  已暂停: { 'zh-TW': '已暫停', en: 'Paused', ja: '一時停止' },
  '缓冲中…': { 'zh-TW': '緩衝中…', en: 'Buffering…', ja: 'バッファリング中…' },
  '加载中…': { 'zh-TW': '載入中…', en: 'Loading…', ja: '読み込み中…' },
  '解析中…': { 'zh-TW': '解析中…', en: 'Resolving…', ja: '解析中…' },
  播放出错: { 'zh-TW': '播放出錯', en: 'Playback error', ja: '再生エラー' },
  播放结束: { 'zh-TW': '播放結束', en: 'Finished', ja: '再生終了' },
  就绪: { 'zh-TW': '就緒', en: 'Ready', ja: '準備完了' },
  空闲: { 'zh-TW': '閒置', en: 'Idle', ja: '待機' },
  'WASM 转码中…': { 'zh-TW': 'WASM 轉碼中…', en: 'Transcoding with WASM…', ja: 'WASM で変換中…' },
  上一首: { 'zh-TW': '上一首', en: 'Previous', ja: '前の曲' },
  下一首: { 'zh-TW': '下一首', en: 'Next', ja: '次の曲' },
  暂停: { 'zh-TW': '暫停', en: 'Pause', ja: '一時停止' },
  随机播放: { 'zh-TW': '隨機播放', en: 'Shuffle', ja: 'シャッフル' },
  循环模式: { 'zh-TW': '循環模式', en: 'Repeat mode', ja: 'リピートモード' },
  音量: { 'zh-TW': '音量', en: 'Volume', ja: '音量' },
  播放速度: { 'zh-TW': '播放速度', en: 'Speed', ja: '再生速度' },
  查看评论: { 'zh-TW': '查看評論', en: 'Comments', ja: 'コメント' },
  歌词: { 'zh-TW': '歌詞', en: 'Lyrics', ja: '歌詞' },
  队列: { 'zh-TW': '佇列', en: 'Queue', ja: 'キュー' },
  '选择分 P': { 'zh-TW': '選擇分 P', en: 'Choose part', ja: 'パートを選択' },
  '上一 P': { 'zh-TW': '上一 P', en: 'Previous part', ja: '前のパート' },
  '下一 P': { 'zh-TW': '下一 P', en: 'Next part', ja: '次のパート' },
  '搜索分 P': { 'zh-TW': '搜尋分 P', en: 'Search parts', ja: 'パートを検索' },
  '没有匹配的分 P。': {
    'zh-TW': '沒有符合的分 P。',
    en: 'No matching part.',
    ja: '一致するパートはありません。',
  },
  暂无歌词: { 'zh-TW': '暫無歌詞', en: 'No lyrics', ja: '歌詞はありません' },
  '该音轨正在转码，暂不支持拖动进度。': {
    'zh-TW': '該音軌正在轉碼，暫不支援拖動進度。',
    en: 'This track is transcoding; seeking is not available yet.',
    ja: 'この音声は変換中です。シークはまだできません。',
  },
  睡眠定时: { 'zh-TW': '睡眠定時', en: 'Sleep timer', ja: 'スリープタイマー' },
  '15 分钟': { 'zh-TW': '15 分鐘', en: '15 minutes', ja: '15 分' },
  '30 分钟': { 'zh-TW': '30 分鐘', en: '30 minutes', ja: '30 分' },
  '60 分钟': { 'zh-TW': '60 分鐘', en: '60 minutes', ja: '60 分' },
  取消定时: { 'zh-TW': '取消定時', en: 'Cancel timer', ja: 'タイマーを解除' },
  自定义睡眠定时分钟: {
    'zh-TW': '自訂睡眠定時（分鐘）',
    en: 'Custom sleep timer (minutes)',
    ja: 'スリープタイマー（分）',
  },

  关闭: { 'zh-TW': '關閉', en: 'Close', ja: '閉じる' },
  清除: { 'zh-TW': '清除', en: 'Clear', ja: 'クリア' },
  加载更多: { 'zh-TW': '載入更多', en: 'Load more', ja: 'さらに読み込む' },
  取消: { 'zh-TW': '取消', en: 'Cancel', ja: 'キャンセル' },
  删除: { 'zh-TW': '刪除', en: 'Delete', ja: '削除' },
  上移: { 'zh-TW': '上移', en: 'Move up', ja: '上へ' },
  下移: { 'zh-TW': '下移', en: 'Move down', ja: '下へ' },
  从队列移除: { 'zh-TW': '從佇列移除', en: 'Remove from queue', ja: 'キューから削除' },
  删除记录: { 'zh-TW': '刪除記錄', en: 'Remove entry', ja: '履歴を削除' },
  清空队列: { 'zh-TW': '清空佇列', en: 'Clear queue', ja: 'キューを空にする' },
  '队列为空。粘贴 B 站链接或从搜索/收藏添加。': {
    'zh-TW': '佇列為空。貼上 B 站連結或從搜尋/收藏加入。',
    en: 'The queue is empty. Paste a Bilibili link or add one from Search/Favorites.',
    ja: 'キューは空です。B 站のリンクを貼るか、検索・お気に入りから追加してください。',
  },
  按住并拖动歌曲可排序: {
    'zh-TW': '按住並拖動歌曲可排序',
    en: 'Drag tracks to reorder',
    ja: 'ドラッグして並べ替え',
  },

  账号: { 'zh-TW': '帳號', en: 'Account', ja: 'アカウント' },
  未登录: { 'zh-TW': '未登入', en: 'Not signed in', ja: '未ログイン' },
  已登录: { 'zh-TW': '已登入', en: 'Signed in', ja: 'ログイン済み' },
  '登录后可搜索、同步收藏夹': {
    'zh-TW': '登入後可搜尋、同步收藏夾',
    en: 'Sign in to search and sync favorites',
    ja: 'ログインすると検索やお気に入り同期が使えます',
  },
  退出登录: { 'zh-TW': '登出', en: 'Sign out', ja: 'ログアウト' },
  二维码登录: { 'zh-TW': '二維碼登入', en: 'QR login', ja: 'QR ログイン' },
  '粘贴 Cookie': { 'zh-TW': '貼上 Cookie', en: 'Paste cookie', ja: 'Cookie を貼り付け' },
  默认音质: { 'zh-TW': '預設音質', en: 'Default quality', ja: 'デフォルト音質' },
  '自动（最高可用）': {
    'zh-TW': '自動（最高可用）',
    en: 'Auto (best available)',
    ja: '自動（最高画質）',
  },
  封面取色: { 'zh-TW': '封面取色', en: 'Accent from cover', ja: 'カバーから配色' },
  状态栏播放控制: {
    'zh-TW': '狀態列播放控制',
    en: 'Status bar controls',
    ja: 'ステータスバーの操作ボタン',
  },
  状态栏曲目信息: {
    'zh-TW': '狀態列曲目資訊',
    en: 'Status bar track info',
    ja: 'ステータスバーの曲情報',
  },
  状态栏歌词: { 'zh-TW': '狀態列歌詞', en: 'Status bar lyrics', ja: 'ステータスバーの歌詞' },
  主题配色: { 'zh-TW': '主題配色', en: 'Color theme', ja: 'カラーテーマ' },
  默认收藏夹目标: {
    'zh-TW': '預設收藏夾目標',
    en: 'Default favorite target',
    ja: 'デフォルトのお気に入り先',
  },
  'FFmpeg 二进制': { 'zh-TW': 'FFmpeg 二進位', en: 'FFmpeg binary', ja: 'FFmpeg バイナリ' },
  '优先使用 FFmpeg WASM': {
    'zh-TW': '優先使用 FFmpeg WASM',
    en: 'Prefer FFmpeg WASM',
    ja: 'FFmpeg WASM を優先',
  },
  音频缓存: { 'zh-TW': '音訊快取', en: 'Audio cache', ja: 'オーディオキャッシュ' },
  可用: { 'zh-TW': '可用', en: 'Available', ja: '利用可能' },
  '未找到，部分音轨无法播放': {
    'zh-TW': '未找到，部分音軌無法播放',
    en: 'Not found; some tracks cannot play',
    ja: '見つかりません。一部の音声は再生できません',
  },
  点击刷新: { 'zh-TW': '點擊重新整理', en: 'Click to refresh', ja: 'クリックして更新' },
  配置: { 'zh-TW': '設定', en: 'Configure', ja: '設定' },
  清理: { 'zh-TW': '清理', en: 'Clear', ja: 'クリア' },
  更多: { 'zh-TW': '更多', en: 'More', ja: 'その他' },
  导入歌单: { 'zh-TW': '匯入歌單', en: 'Import playlist', ja: 'プレイリストを読み込む' },
  'VS Code 设置': { 'zh-TW': 'VS Code 設定', en: 'VS Code settings', ja: 'VS Code 設定' },
  界面语言: { 'zh-TW': '介面語言', en: 'Language', ja: '表示言語' },
  自动: { 'zh-TW': '自動', en: 'Auto', ja: '自動' },
  跟随主题: { 'zh-TW': '跟隨主題', en: 'Follow theme', ja: 'テーマに従う' },
  樱花: { 'zh-TW': '櫻花', en: 'Sakura', ja: '桜' },
  海洋: { 'zh-TW': '海洋', en: 'Ocean', ja: '海' },
  森林: { 'zh-TW': '森林', en: 'Forest', ja: '森' },
  日落: { 'zh-TW': '日落', en: 'Sunset', ja: '夕日' },
  紫罗兰: { 'zh-TW': '紫羅蘭', en: 'Violet', ja: 'すみれ' },
  选择: { 'zh-TW': '選擇', en: 'Choose', ja: '選択' },
  'B 站默认收藏夹': {
    'zh-TW': 'B 站預設收藏夾',
    en: 'Bilibili default folder',
    ja: 'B 站のデフォルト',
  },

  最近搜索: { 'zh-TW': '最近搜尋', en: 'Recent searches', ja: '最近の検索' },
  清空: { 'zh-TW': '清空', en: 'Clear', ja: 'クリア' },
  加入队列: { 'zh-TW': '加入佇列', en: 'Add to queue', ja: 'キューに追加' },
  已在队列中: { 'zh-TW': '已在佇列中', en: 'Already queued', ja: '追加済み' },
  '双击视频结果可直接播放': {
    'zh-TW': '雙擊影片結果可直接播放',
    en: 'Double-click a result to play',
    ja: 'ダブルクリックで再生',
  },
  视频: { 'zh-TW': '影片', en: 'Videos', ja: '動画' },
  'UP 主': { 'zh-TW': 'UP 主', en: 'Creators', ja: '投稿者' },
  '没有结果': { 'zh-TW': '沒有結果', en: 'No results', ja: '結果がありません' },
  '搜索 B 站内容': {
    'zh-TW': '搜尋 B 站內容',
    en: 'Search Bilibili',
    ja: 'B 站を検索',
  },
  '搜索关键词、B 站链接、BV/AV 号': {
    'zh-TW': '搜尋關鍵字、B 站連結、BV/AV 號',
    en: 'Search keywords, Bilibili links, BV/AV',
    ja: 'キーワード・B 站リンク・BV/AV を検索',
  },
  '输入关键词或 B 站链接后回车': {
    'zh-TW': '輸入關鍵字或 B 站連結後按 Enter',
    en: 'Type a keyword or a Bilibili link, then press Enter',
    ja: 'キーワードまたは B 站リンクを入力して Enter',
  },
  '无法识别的 B 站链接或 ID': {
    'zh-TW': '無法識別的 B 站連結或 ID',
    en: 'Unrecognized Bilibili link or ID',
    ja: '認識できない B 站リンクまたは ID',
  },
  '输入关键词后回车': {
    'zh-TW': '輸入關鍵詞後按 Enter',
    en: 'Type a keyword and press Enter',
    ja: 'キーワードを入力して Enter',
  },
  搜索最近播放: { 'zh-TW': '搜尋最近播放', en: 'Search recent plays', ja: '最近の再生を検索' },
  最近播放: { 'zh-TW': '最近播放', en: 'Recent plays', ja: '最近の再生' },
  今天: { 'zh-TW': '今天', en: 'Today', ja: '今日' },
  昨天: { 'zh-TW': '昨天', en: 'Yesterday', ja: '昨日' },
  更早: { 'zh-TW': '更早', en: 'Earlier', ja: 'それ以前' },
  还没有播放记录: {
    'zh-TW': '還沒有播放記錄',
    en: 'No plays yet',
    ja: '再生履歴はまだありません',
  },
  没有匹配的记录: {
    'zh-TW': '沒有符合的記錄',
    en: 'No matching entries',
    ja: '一致する履歴はありません',
  },
  '播放过的歌曲会显示在这里。': {
    'zh-TW': '播放過的歌曲會顯示在這裡。',
    en: 'Played tracks will appear here.',
    ja: '再生した曲がここに表示されます。',
  },
  '尝试其他关键词。': {
    'zh-TW': '嘗試其他關鍵詞。',
    en: 'Try another keyword.',
    ja: '別のキーワードをお試しください。',
  },
  热门音乐: { 'zh-TW': '熱門音樂', en: 'Popular music', ja: '人気の音楽' },
  搜索热门音乐: {
    'zh-TW': '搜尋熱門音樂',
    en: 'Search popular music',
    ja: '人気の音楽を検索',
  },
  刷新热门: { 'zh-TW': '重新整理熱門', en: 'Refresh popular', ja: '人気を更新' },
  双击歌曲可直接播放: {
    'zh-TW': '雙擊歌曲可直接播放',
    en: 'Double-click a song to play',
    ja: 'ダブルクリックで再生',
  },
  没有热门内容: {
    'zh-TW': '沒有熱門內容',
    en: 'No popular items',
    ja: '人気の項目はありません',
  },
  '稍后重试。': { 'zh-TW': '稍後重試。', en: 'Try again later.', ja: '後でもう一度お試しください。' },

  评论: { 'zh-TW': '評論', en: 'Comments', ja: 'コメント' },
  '写评论…': { 'zh-TW': '寫評論…', en: 'Write a comment…', ja: 'コメントを書く…' },
  发送: { 'zh-TW': '傳送', en: 'Send', ja: '送信' },
  '发送中…': { 'zh-TW': '傳送中…', en: 'Sending…', ja: '送信中…' },
  关闭评论: { 'zh-TW': '關閉評論', en: 'Close comments', ja: 'コメントを閉じる' },
  还没有评论: { 'zh-TW': '還沒有評論', en: 'No comments yet', ja: 'コメントはまだありません' },
  下滑加载更多: {
    'zh-TW': '下滑載入更多',
    en: 'Scroll for more',
    ja: 'スクロールでさらに読み込む',
  },
  '暂时没有可显示的评论。': {
    'zh-TW': '暫時沒有可顯示的評論。',
    en: 'There are no comments to show.',
    ja: '表示できるコメントはありません。',
  },
  '查看 {count} 条回复': {
    'zh-TW': '查看 {count} 則回覆',
    en: 'View {count} replies',
    ja: '{count} 件の返信を見る',
  },
  收起回复: { 'zh-TW': '收合回覆', en: 'Hide replies', ja: '返信を閉じる' },
  加载更多回复: {
    'zh-TW': '載入更多回覆',
    en: 'Load more replies',
    ja: '返信をさらに読み込む',
  },
  '回复加载中…': { 'zh-TW': '回覆載入中…', en: 'Loading replies…', ja: '返信を読み込み中…' },
  '评论加载中…': { 'zh-TW': '評論載入中…', en: 'Loading comments…', ja: 'コメントを読み込み中…' },
  没有更多评论了: {
    'zh-TW': '沒有更多評論了',
    en: 'No more comments',
    ja: 'これ以上のコメントはありません',
  },
  '赞 {count}': { 'zh-TW': '讚 {count}', en: '{count} likes', ja: 'いいね {count}' },

  扫码登录: { 'zh-TW': '掃碼登入', en: 'Sign in with QR', ja: 'QR でログイン' },
  '使用 Bilibili 客户端扫码并在手机上确认。': {
    'zh-TW': '使用 Bilibili 用戶端掃碼並在手機上確認。',
    en: 'Scan with the Bilibili app and confirm on your phone.',
    ja: 'Bilibili アプリでスキャンし、スマホで確認してください。',
  },

  无需刷新: { 'zh-TW': '無需重新整理', en: 'No refresh needed', ja: '更新は不要' },
  '取消 B 站收藏': {
    'zh-TW': '取消 B 站收藏',
    en: 'Remove from Bilibili favorites',
    ja: 'B 站のお気に入りから削除',
  },
  '已加入队列：{title}': {
    'zh-TW': '已加入佇列：{title}',
    en: 'Added to queue: {title}',
    ja: 'キューに追加しました：{title}',
  },
  该歌曲已在队列中: {
    'zh-TW': '該歌曲已在佇列中',
    en: 'This song is already queued',
    ja: 'この曲はすでにキューにあります',
  },
  '请先登录 B 站账号': {
    'zh-TW': '請先登入 B 站帳號',
    en: 'Sign in to Bilibili first',
    ja: '先に B 站にログインしてください',
  },
  当前没有播放条目: {
    'zh-TW': '目前沒有播放項目',
    en: 'Nothing is playing',
    ja: '再生中の項目はありません',
  },
  '收藏夹同步失败，请稍后重试': {
    'zh-TW': '收藏夾同步失敗，請稍後重試',
    en: 'Failed to sync favorites. Try again later.',
    ja: 'お気に入りの同期に失敗しました。後でもう一度お試しください。',
  },
};

export function translate(locale: ResolvedLocale, text: string, params?: Record<string, string | number>): string {
  if (locale === 'zh-CN') {
    return applyParams(text, params);
  }
  const entry = CATALOG[text];
  const template = entry ? entry[locale] : text;
  return applyParams(template, params);
}

function applyParams(text: string, params?: Record<string, string | number>): string {
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
