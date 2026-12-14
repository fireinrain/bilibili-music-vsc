export interface BiliSessionSecrets {
  sessData: string;
  biliJct: string;
  dedeUserId: string;
  refreshToken?: string;
}

export function hasRequiredCredentials(secrets: BiliSessionSecrets): boolean {
  return Boolean(secrets.sessData && secrets.biliJct && secrets.dedeUserId);
}

/** Builds the Cookie header. Never log the result. */
export function buildCookieHeader(secrets: BiliSessionSecrets): string {
  const parts = [`SESSDATA=${secrets.sessData}`];
  if (secrets.biliJct) {
    parts.push(`bili_jct=${secrets.biliJct}`);
  }
  if (secrets.dedeUserId) {
    parts.push(`DedeUserID=${secrets.dedeUserId}`);
  }
  return parts.join('; ');
}
