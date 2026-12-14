export interface CoverGateway {
  registerCover(coverUrl: string): { token: string; url: string };
  disposeSession(token: string): void;
}

interface CoverEntry {
  token: string;
  url: string;
}

/**
 * Maps remote cover URLs to short-lived loopback URLs so the webview can read
 * pixels for accent extraction under a strict CSP. Falls back to the original
 * URL when the gateway is unavailable.
 */
export class CoverProxy {
  private readonly gateway: CoverGateway;
  private readonly maxEntries: number;
  private readonly entries = new Map<string, CoverEntry>();

  constructor(gateway: CoverGateway, maxEntries = 128) {
    this.gateway = gateway;
    this.maxEntries = Math.max(1, maxEntries);
  }

  get size(): number {
    return this.entries.size;
  }

  resolve(coverUrl: string | undefined): string | undefined {
    if (!coverUrl) {
      return undefined;
    }
    const cached = this.entries.get(coverUrl);
    if (cached) {
      this.entries.delete(coverUrl);
      this.entries.set(coverUrl, cached);
      return cached.url;
    }

    try {
      const resource = this.gateway.registerCover(coverUrl);
      this.entries.set(coverUrl, { token: resource.token, url: resource.url });
      this.evict();
      return resource.url;
    } catch {
      return coverUrl;
    }
  }

  private evict(): void {
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.entries().next().value;
      if (!oldest) {
        return;
      }
      const [url, entry] = oldest;
      this.entries.delete(url);
      this.gateway.disposeSession(entry.token);
    }
  }
}
