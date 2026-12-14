import { FFmpeg } from '@ffmpeg/ffmpeg';

let instance: FFmpeg | null = null;
let loading: Promise<FFmpeg> | null = null;

/** Base webview URI injected by the host into #app. */
export function ffmpegAssetBase(): string {
  return document.getElementById('app')?.dataset.ffmpegBase ?? '';
}

export async function getWasmFfmpeg(): Promise<FFmpeg> {
  if (instance?.loaded) {
    return instance;
  }
  if (loading) {
    return loading;
  }
  const base = ffmpegAssetBase();
  if (!base) {
    throw new Error('FFmpeg WASM assets are not available.');
  }

  loading = (async () => {
    const ffmpeg = new FFmpeg();
    await ffmpeg.load({
      coreURL: `${base}/ffmpeg-core.js`,
      wasmURL: `${base}/ffmpeg-core.wasm`,
      classWorkerURL: `${base}/worker.js`,
    });
    instance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await loading;
  } finally {
    loading = null;
  }
}

/** Transcodes an audio container to MP3 entirely inside the webview. */
export async function transcodeToMp3(input: Uint8Array): Promise<Uint8Array> {
  const ffmpeg = await getWasmFfmpeg();
  const inputName = 'input.m4s';
  const outputName = 'output.mp3';

  await ffmpeg.writeFile(inputName, input);
  try {
    const code = await ffmpeg.exec([
      '-i',
      inputName,
      '-vn',
      '-map',
      '0:a:0',
      '-f',
      'mp3',
      '-acodec',
      'libmp3lame',
      outputName,
      '-y',
    ]);
    if (code !== 0) {
      throw new Error(`FFmpeg WASM exited with code ${code}`);
    }
    const output = await ffmpeg.readFile(outputName);
    if (typeof output === 'string') {
      throw new Error('FFmpeg WASM returned text output.');
    }
    return output;
  } finally {
    await ffmpeg.deleteFile(inputName).catch(() => false);
    await ffmpeg.deleteFile(outputName).catch(() => false);
  }
}
