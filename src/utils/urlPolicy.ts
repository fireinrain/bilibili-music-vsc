/** Suffix allowlist: `foo.bilivideo.com` is allowed, `evilbilivideo.com` is not. */
export function isHostAllowed(hostname: string, allowed: readonly string[]): boolean {
  const host = hostname.toLowerCase();
  return allowed.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
