import { build, context } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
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

async function run() {
  if (watch) {
    const extensionCtx = await context(extensionOptions);
    const webviewCtx = await context(webviewOptions);
    await Promise.all([extensionCtx.watch(), webviewCtx.watch()]);
    await buildWebviewStyles();
    return;
  }

  await Promise.all([build(extensionOptions), build(webviewOptions)]);
  await buildWebviewStyles();
}

await run();
