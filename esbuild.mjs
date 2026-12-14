import { build, context } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const extensionOptions = {
  bundle: true,
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  sourcesContent: false,
  logLevel: 'info',
  minify: production,
  sourcemap: !production,
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
};

/** @type {import('esbuild').BuildOptions} */
const webviewOptions = {
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  sourcesContent: false,
  logLevel: 'info',
  minify: production,
  sourcemap: !production,
  entryPoints: ['webview-ui/src/main.ts'],
  outfile: 'dist/webview/main.js',
};

/** @type {import('esbuild').BuildOptions} */
const ffmpegWorkerOptions = {
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  sourcesContent: false,
  logLevel: 'info',
  minify: production,
  sourcemap: false,
  entryPoints: ['node_modules/@ffmpeg/ffmpeg/dist/esm/worker.js'],
  outfile: 'dist/webview/ffmpeg/worker.js',
};

async function buildWebviewStyles() {
  const from = 'webview-ui/src/styles/main.css';
  const css = await readFile(from, 'utf8');
  const result = await postcss([tailwindcss()]).process(css, {
    from,
    to: 'dist/webview/main.css',
  });
  await mkdir('dist/webview', { recursive: true });
  await writeFile('dist/webview/main.css', result.css);
}

async function buildFfmpegAssets() {
  await mkdir('dist/webview/ffmpeg', { recursive: true });
  await copyFile(
    'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js',
    'dist/webview/ffmpeg/ffmpeg-core.js',
  );
  await copyFile(
    'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
    'dist/webview/ffmpeg/ffmpeg-core.wasm',
  );
}

async function run() {
  if (watch) {
    const extensionCtx = await context(extensionOptions);
    const webviewCtx = await context(webviewOptions);
    const workerCtx = await context(ffmpegWorkerOptions);
    await Promise.all([extensionCtx.watch(), webviewCtx.watch(), workerCtx.watch()]);
    await buildWebviewStyles();
    await buildFfmpegAssets();
    return;
  }

  await Promise.all([
    build(extensionOptions),
    build(webviewOptions),
    build(ffmpegWorkerOptions),
  ]);
  await buildWebviewStyles();
  await buildFfmpegAssets();
}

await run();
