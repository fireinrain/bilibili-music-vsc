import type * as vscode from 'vscode';

export function buildContentSecurityPolicy(webview: vscode.Webview, nonce: string): string {
  const source = webview.cspSource;
  return [
    "default-src 'none'",
    `style-src ${source} 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`,
    `img-src ${source} data: http://127.0.0.1:* https://*.hdslb.com https://*.biliimg.com`,
    `media-src ${source} http://127.0.0.1:*`,
    `connect-src http://127.0.0.1:*`,
    `font-src ${source}`,
  ].join('; ');
}
