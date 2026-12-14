import { describe, expect, it } from 'vitest';
import {
  isAllowedWebviewOrigin,
  isAllowedGatewayMethod,
  isValidGatewayHost,
  parseGatewayRoute,
} from '../../src/playback/requestPolicy';

const token = 'A'.repeat(43);

describe('parseGatewayRoute', () => {
  it('accepts media and cover routes', () => {
    expect(parseGatewayRoute(`/media/${token}`)).toEqual({ kind: 'media', token });
    expect(parseGatewayRoute(`/cover/${token}?v=1`)).toEqual({ kind: 'cover', token });
  });

  it('rejects unknown or malformed routes', () => {
    expect(parseGatewayRoute(undefined)).toBeNull();
    expect(parseGatewayRoute('/other/' + token)).toBeNull();
    expect(parseGatewayRoute('/media/short')).toBeNull();
    expect(parseGatewayRoute('/media/' + token + '/extra')).toBeNull();
    expect(parseGatewayRoute('http://[invalid')).toBeNull();
  });
});

describe('request policy helpers', () => {
  it('only allows GET and HEAD', () => {
    expect(isAllowedGatewayMethod('GET')).toBe(true);
    expect(isAllowedGatewayMethod('HEAD')).toBe(true);
    expect(isAllowedGatewayMethod('POST')).toBe(false);
    expect(isAllowedGatewayMethod(undefined)).toBe(false);
  });

  it('requires the exact loopback Host header', () => {
    expect(isValidGatewayHost('127.0.0.1:43210', 43210)).toBe(true);
    expect(isValidGatewayHost('localhost:43210', 43210)).toBe(false);
    expect(isValidGatewayHost('127.0.0.1:1', 43210)).toBe(false);
    expect(isValidGatewayHost(undefined, 43210)).toBe(false);
  });

  it('only trusts vscode-webview origins for cover CORS', () => {
    expect(isAllowedWebviewOrigin('vscode-webview://abc')).toBe(true);
    expect(isAllowedWebviewOrigin('https://evil.com')).toBe(false);
    expect(isAllowedWebviewOrigin('vscode-webview://user:pass@abc')).toBe(false);
    expect(isAllowedWebviewOrigin(undefined)).toBe(false);
  });
});
