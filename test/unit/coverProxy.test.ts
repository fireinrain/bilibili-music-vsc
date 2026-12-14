import { describe, expect, it } from 'vitest';
import { CoverProxy, type CoverGateway } from '../../src/webview/coverProxy';

class FakeGateway implements CoverGateway {
  counter = 0;
  registered: string[] = [];
  disposed: string[] = [];
  fail = false;

  registerCover(coverUrl: string): { token: string; url: string } {
    if (this.fail) {
      throw new Error('gateway stopped');
    }
    this.registered.push(coverUrl);
    this.counter += 1;
    return { token: `t${this.counter}`, url: `http://127.0.0.1:1/cover/t${this.counter}` };
  }

  disposeSession(token: string): void {
    this.disposed.push(token);
  }
}

describe('CoverProxy', () => {
  it('returns undefined for missing covers', () => {
    expect(new CoverProxy(new FakeGateway()).resolve(undefined)).toBeUndefined();
  });

  it('caches and reuses loopback URLs', () => {
    const gateway = new FakeGateway();
    const proxy = new CoverProxy(gateway);
    const first = proxy.resolve('https://i0.hdslb.com/a.jpg');
    const second = proxy.resolve('https://i0.hdslb.com/a.jpg');
    expect(first).toBe(second);
    expect(gateway.registered).toEqual(['https://i0.hdslb.com/a.jpg']);
  });

  it('evicts the least recently used cover', () => {
    const gateway = new FakeGateway();
    const proxy = new CoverProxy(gateway, 2);
    proxy.resolve('https://i0.hdslb.com/a.jpg');
    proxy.resolve('https://i0.hdslb.com/b.jpg');
    proxy.resolve('https://i0.hdslb.com/a.jpg'); // refresh a
    proxy.resolve('https://i0.hdslb.com/c.jpg'); // evicts b

    expect(gateway.disposed).toEqual(['t2']);
    expect(proxy.size).toBe(2);
  });

  it('falls back to the original URL when the gateway fails', () => {
    const gateway = new FakeGateway();
    gateway.fail = true;
    expect(new CoverProxy(gateway).resolve('https://i0.hdslb.com/a.jpg')).toBe(
      'https://i0.hdslb.com/a.jpg',
    );
  });
});
