export type GatewayResourceKind = 'media' | 'cover';

export interface GatewayRoute {
  kind: GatewayResourceKind;
  token: string;
}

const ROUTE_PATTERN = /^\/(media|cover)\/([A-Za-z0-9_-]{43})$/;

export function parseGatewayRoute(rawUrl: string | undefined): GatewayRoute | null {
  if (!rawUrl) {
    return null;
  }
  let pathname: string;
  try {
    pathname = new URL(rawUrl, 'http://127.0.0.1').pathname;
  } catch {
    return null;
  }
  const match = ROUTE_PATTERN.exec(pathname);
  if (!match) {
    return null;
  }
  const kind = match[1];
  const token = match[2];
  if (kind !== 'media' && kind !== 'cover') {
    return null;
  }
  if (!token) {
    return null;
  }
  return { kind, token };
}

export function isAllowedGatewayMethod(method: string | undefined): method is 'GET' | 'HEAD' {
  return method === 'GET' || method === 'HEAD';
}

/** Rejects DNS-rebinding style requests that reach the loopback port with another Host. */
export function isValidGatewayHost(hostHeader: string | undefined, port: number): boolean {
  return hostHeader === `127.0.0.1:${port}`;
}

/** Cover responses may only be read cross-origin by the VS Code webview (for canvas). */
export function isAllowedCoverOrigin(origin: string | undefined): origin is string {
  if (!origin) {
    return false;
  }
  try {
    const url = new URL(origin);
    return url.protocol === 'vscode-webview:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}
